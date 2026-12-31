// server/rooms.js
// Room manager with real Create/Join/Code/Host/Reconnect/Puzzle/Door sync

const { YunaAI } = require('./enemyAI');

const MAX_PLAYERS = 4;
const CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function createInitialDoors() {
  return {
    door_class: { id: 'door_class', open: false, locked: false, keyId: null },
    door_library: { id: 'door_library', open: false, locked: true, keyId: 'key_library' },
    door_teacher: { id: 'door_teacher', open: false, locked: false, keyId: null },
    door_toilet: { id: 'door_toilet', open: false, locked: false, keyId: null },
    door_storage: { id: 'door_storage', open: false, locked: true, keyId: 'key_storage' },
    door_exit: { id: 'door_exit', open: false, locked: true, keyId: 'key_exit' }
  };
}

function createInitialItems() {
  return {
    key_library: { id: 'key_library', label: 'Kunci Perpustakaan', collected: false, collectedBy: null },
    key_storage: { id: 'key_storage', label: 'Kunci Gudang', collected: false, collectedBy: null },
    key_exit: { id: 'key_exit', label: 'Kunci Gerbang Keluar', collected: false, collectedBy: null },
    battery_1: { id: 'battery_1', label: 'Baterai Senter', collected: false, collectedBy: null },
    battery_2: { id: 'battery_2', label: 'Baterai Senter', collected: false, collectedBy: null },
    fuse_1: { id: 'fuse_1', label: 'Sekering Panel #1', collected: false, collectedBy: null },
    fuse_2: { id: 'fuse_2', label: 'Sekering Panel #2', collected: false, collectedBy: null }
  };
}

class RoomManager {
  constructor() {
    this.rooms = new Map();
  }

  generateCode() {
    let code = '';
    do {
      code = '';
      for (let i = 0; i < 5; i++) {
        code += CHARS[Math.floor(Math.random() * CHARS.length)];
      }
    } while (this.rooms.has(code));
    return code;
  }

  createRoom(socketId, playerName) {
    const code = this.generateCode();
    const room = {
      code,
      hostId: socketId,
      started: false,
      ended: false,
      ending: null,
      players: new Map(),
      doors: createInitialDoors(),
      items: createInitialItems(),
      fusesInstalled: 0,
      powerRestored: false,
      yuna: new YunaAI(),
      createdAt: Date.now()
    };

    const player = this._createPlayer(socketId, playerName, 0);
    room.players.set(socketId, player);
    this.rooms.set(code, room);
    return room;
  }

  joinRoom(code, socketId, playerName) {
    const cleanCode = String(code || '').trim().toUpperCase();
    const room = this.rooms.get(cleanCode);
    if (!room) return { error: 'Kode room tidak ditemukan.' };
    if (room.players.size >= MAX_PLAYERS) return { error: 'Room sudah penuh (maks 4 pemain).' };
    if (room.ended) return { error: 'Permainan di room ini sudah berakhir.' };

    const slot = room.players.size;
    const player = this._createPlayer(socketId, playerName, slot);
    room.players.set(socketId, player);
    return { room, player };
  }

  reconnectPlayer(code, oldToken, newSocketId) {
    const cleanCode = String(code || '').trim().toUpperCase();
    const room = this.rooms.get(cleanCode);
    if (!room) return { error: 'Room tidak ditemukan untuk reconnect.' };

    let matchedKey = null;
    let matchedPlayer = null;
    for (const [key, p] of room.players.entries()) {
      if (p.token === oldToken) {
        matchedKey = key;
        matchedPlayer = p;
        break;
      }
    }

    if (!matchedPlayer) return { error: 'Sesi pemain sebelumnya tidak ditemukan.' };

    room.players.delete(matchedKey);
    matchedPlayer.id = newSocketId;
    matchedPlayer.connected = true;
    room.players.set(newSocketId, matchedPlayer);

    if (room.hostId === matchedKey) {
      room.hostId = newSocketId;
    }

    return { room, player: matchedPlayer };
  }

  _createPlayer(socketId, name, slot) {
    const spawns = [
      { x: -1.4, z: 16 },
      { x: 1.4, z: 16 },
      { x: -1.4, z: 14.2 },
      { x: 1.4, z: 14.2 }
    ];
    const sp = spawns[slot % spawns.length];
    return {
      id: socketId,
      token: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`,
      name: String(name || `Pemain ${slot + 1}`).slice(0, 16),
      x: sp.x,
      y: 0,
      z: sp.z,
      yaw: 0,
      pitch: 0,
      alive: true,
      crouching: false,
      sprinting: false,
      hiding: false,
      flashlightOn: true,
      escaped: false,
      connected: true,
      keys: []
    };
  }

  removePlayer(socketId) {
    for (const [code, room] of this.rooms.entries()) {
      if (room.players.has(socketId)) {
        room.players.delete(socketId);
        if (room.players.size === 0) {
          this.rooms.delete(code);
          return { code, room: null };
        }
        if (room.hostId === socketId) {
          const nextHost = room.players.keys().next().value;
          room.hostId = nextHost;
        }
        return { code, room };
      }
    }
    return null;
  }

  getRoomBySocket(socketId) {
    for (const room of this.rooms.values()) {
      if (room.players.has(socketId)) return room;
    }
    return null;
  }

  serializeRoom(room) {
    return {
      code: room.code,
      hostId: room.hostId,
      started: room.started,
      ended: room.ended,
      ending: room.ending,
      fusesInstalled: room.fusesInstalled,
      powerRestored: room.powerRestored,
      players: Array.from(room.players.values()).map((p) => ({
        id: p.id,
        name: p.name,
        x: p.x,
        y: p.y,
        z: p.z,
        yaw: p.yaw,
        pitch: p.pitch,
        alive: p.alive,
        crouching: p.crouching,
        sprinting: p.sprinting,
        hiding: p.hiding,
        flashlightOn: p.flashlightOn,
        escaped: p.escaped,
        keys: p.keys
      })),
      doors: room.doors,
      items: room.items,
      yuna: room.yuna.getSnapshot()
    };
  }

  teamHasKey(room, keyId) {
    for (const p of room.players.values()) {
      if (p.keys.includes(keyId)) return true;
    }
    return false;
  }

  evaluateEnding(room) {
    const allPlayers = Array.from(room.players.values());
    const alive = allPlayers.filter((p) => p.alive && !p.escaped);
    const escaped = allPlayers.filter((p) => p.escaped);

    if (escaped.length > 0 && alive.length === 0) {
      room.ended = true;
      room.ending = escaped.length === allPlayers.length
        ? 'TRUE_ENDING'
        : 'SURVIVOR_ENDING';
      return room.ending;
    }

    if (alive.length === 0 && escaped.length === 0) {
      room.ended = true;
      room.ending = 'OBSESSION_ENDING';
      return room.ending;
    }
    return null;
  }
}

module.exports = { RoomManager, MAX_PLAYERS };
