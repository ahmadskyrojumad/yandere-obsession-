// server/server.js
// Real Socket.IO + Express multiplayer server for YANDERE: OBSESSION

const path = require('path');
const http = require('http');
const express = require('express');
const cors = require('cors');
const { Server } = require('socket.io');
const { RoomManager } = require('./rooms');

const PORT = process.env.PORT || 3000;
const app = express();
app.use(cors());
app.use(express.json());

// Serve static client files when deployed together
const clientRoot = path.join(__dirname, '..');
app.use(express.static(clientRoot));

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', game: 'YANDERE: OBSESSION', rooms: roomManager.rooms.size });
});

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  },
  pingTimeout: 20000,
  pingInterval: 10000
});

const roomManager = new RoomManager();

io.on('connection', (socket) => {
  socket.on('room:create', ({ name } = {}, cb) => {
    const room = roomManager.createRoom(socket.id, name);
    const player = room.players.get(socket.id);
    socket.join(room.code);
    const payload = { ok: true, token: player.token, state: roomManager.serializeRoom(room) };
    if (typeof cb === 'function') cb(payload);
    io.to(room.code).emit('room:state', roomManager.serializeRoom(room));
  });

  socket.on('room:join', ({ code, name } = {}, cb) => {
    const res = roomManager.joinRoom(code, socket.id, name);
    if (res.error) {
      if (typeof cb === 'function') cb({ ok: false, error: res.error });
      return;
    }
    socket.join(res.room.code);
    const payload = { ok: true, token: res.player.token, state: roomManager.serializeRoom(res.room) };
    if (typeof cb === 'function') cb(payload);
    io.to(res.room.code).emit('room:state', roomManager.serializeRoom(res.room));
  });

  socket.on('room:reconnect', ({ code, token } = {}, cb) => {
    const res = roomManager.reconnectPlayer(code, token, socket.id);
    if (res.error) {
      if (typeof cb === 'function') cb({ ok: false, error: res.error });
      return;
    }
    socket.join(res.room.code);
    const payload = { ok: true, token: res.player.token, state: roomManager.serializeRoom(res.room) };
    if (typeof cb === 'function') cb(payload);
    io.to(res.room.code).emit('room:state', roomManager.serializeRoom(res.room));
  });

  socket.on('game:start', (_, cb) => {
    const room = roomManager.getRoomBySocket(socket.id);
    if (!room) return;
    if (room.hostId !== socket.id) {
      if (typeof cb === 'function') cb({ ok: false, error: 'Hanya host yang dapat memulai.' });
      return;
    }
    room.started = true;
    room.ended = false;
    room.ending = null;
    room.yuna.reset();
    io.to(room.code).emit('game:started', roomManager.serializeRoom(room));
    if (typeof cb === 'function') cb({ ok: true });
  });

  socket.on('player:update', (data) => {
    const room = roomManager.getRoomBySocket(socket.id);
    if (!room) return;
    const p = room.players.get(socket.id);
    if (!p || !p.alive) return;

    // Server-side clamp sanity check
    p.x = Math.max(-14.2, Math.min(14.2, Number(data.x) || 0));
    p.y = 0;
    p.z = Math.max(-18.2, Math.min(18.2, Number(data.z) || 0));
    p.yaw = Number(data.yaw) || 0;
    p.pitch = Number(data.pitch) || 0;
    p.crouching = Boolean(data.crouching);
    p.sprinting = Boolean(data.sprinting);
    p.hiding = Boolean(data.hiding);
    p.flashlightOn = Boolean(data.flashlightOn);

    if (p.sprinting && !p.hiding && room.started) {
      room.yuna.notifyNoise(p.x, p.z, 0.7);
    }

    socket.to(room.code).emit('player:moved', {
      id: p.id,
      x: p.x,
      y: p.y,
      z: p.z,
      yaw: p.yaw,
      pitch: p.pitch,
      crouching: p.crouching,
      sprinting: p.sprinting,
      hiding: p.hiding,
      flashlightOn: p.flashlightOn
    });
  });

  socket.on('door:interact', ({ doorId } = {}) => {
    const room = roomManager.getRoomBySocket(socket.id);
    if (!room || !room.started) return;
    const player = room.players.get(socket.id);
    if (!player || !player.alive) return;

    const door = room.doors[doorId];
    if (!door) return;

    if (door.locked) {
      if (doorId === 'door_exit' && !room.powerRestored) {
        socket.emit('game:toast', { message: 'Listrik gerbang mati! Pasang 2 sekering dulu.' });
        return;
      }
      if (door.keyId && !roomManager.teamHasKey(room, door.keyId)) {
        socket.emit('game:toast', { message: 'Pintu terkunci! Cari kuncinya terlebih dahulu.' });
        return;
      }
      door.locked = false;
      door.open = true;
      io.to(room.code).emit('door:updated', { door, by: player.name, unlocked: true });
      room.yuna.notifyNoise(player.x, player.z, 0.9);
      return;
    }

    door.open = !door.open;
    io.to(room.code).emit('door:updated', { door, by: player.name, unlocked: false });
    room.yuna.notifyNoise(player.x, player.z, 0.65);
  });

  socket.on('item:collect', ({ itemId } = {}) => {
    const room = roomManager.getRoomBySocket(socket.id);
    if (!room || !room.started) return;
    const player = room.players.get(socket.id);
    if (!player || !player.alive) return;

    const item = room.items[itemId];
    if (!item || item.collected) return;

    item.collected = true;
    item.collectedBy = player.id;
    if (itemId.startsWith('key_') || itemId.startsWith('fuse_')) {
      player.keys.push(itemId);
    }

    io.to(room.code).emit('item:collected', { itemId, label: item.label, by: player.name, playerId: player.id });
    room.yuna.notifyNoise(player.x, player.z, 0.75);
  });

  socket.on('puzzle:fuse', () => {
    const room = roomManager.getRoomBySocket(socket.id);
    if (!room || !room.started) return;
    const player = room.players.get(socket.id);
    if (!player || !player.alive) return;

    let installed = false;
    for (const fid of ['fuse_1', 'fuse_2']) {
      if (player.keys.includes(fid)) {
        player.keys = player.keys.filter((k) => k !== fid);
        room.fusesInstalled += 1;
        installed = true;
        break;
      }
    }

    if (!installed) {
      socket.emit('game:toast', { message: 'Kamu belum membawa sekering.' });
      return;
    }

    if (room.fusesInstalled >= 2) {
      room.powerRestored = true;
    }
    io.to(room.code).emit('puzzle:updated', {
      fusesInstalled: room.fusesInstalled,
      powerRestored: room.powerRestored,
      by: player.name
    });
    room.yuna.notifyNoise(player.x, player.z, 1.0);
  });

  socket.on('player:escape', () => {
    const room = roomManager.getRoomBySocket(socket.id);
    if (!room || !room.started || !room.doors.door_exit.open) return;
    const player = room.players.get(socket.id);
    if (!player || !player.alive) return;

    player.escaped = true;
    io.to(room.code).emit('room:state', roomManager.serializeRoom(room));

    const ending = roomManager.evaluateEnding(room);
    if (ending) {
      io.to(room.code).emit('game:ended', { ending, state: roomManager.serializeRoom(room) });
    }
  });

  socket.on('disconnect', () => {
    const result = roomManager.removePlayer(socket.id);
    if (result && result.room) {
      io.to(result.code).emit('room:state', roomManager.serializeRoom(result.room));
    }
  });
});

// Authoritative AI simulation loop (15 Hz)
const TICK_MS = 66;
setInterval(() => {
  const dt = TICK_MS / 1000;
  for (const room of roomManager.rooms.values()) {
    if (!room.started || room.ended) continue;

    const snapshot = room.yuna.update(room.players, dt, (caughtId) => {
      const victim = room.players.get(caughtId);
      if (!victim || !victim.alive) return;
      victim.alive = false;
      io.to(room.code).emit('player:caught', {
        playerId: caughtId,
        name: victim.name
      });

      const ending = roomManager.evaluateEnding(room);
      if (ending) {
        io.to(room.code).emit('game:ended', { ending, state: roomManager.serializeRoom(room) });
      }
    });

    io.to(room.code).emit('yuna:state', snapshot);
  }
}, TICK_MS);

server.listen(PORT, '0.0.0.0', () => {
  console.log(`YANDERE: OBSESSION Server berjalan di port ${PORT}`);
});
