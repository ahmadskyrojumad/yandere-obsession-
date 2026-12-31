// Real Socket.IO multiplayer client with reconnect support
export class MultiplayerClient {
  constructor(handlers = {}) {
    this.handlers = handlers;
    this.socket = null;
    this.roomCode = null;
    this.token = null;
    this.myId = null;
    this.hostId = null;
    this.connected = false;
    this._sendAccum = 0;
  }

  connect(serverUrl) {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
    if (typeof window.io !== 'function') {
      throw new Error('Library Socket.IO tidak termuat. Pastikan HP terhubung internet.');
    }
    const targetUrl = (serverUrl || window.location.origin).trim().replace(/\/$/, '');
    this.socket = window.io(targetUrl, {
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 8,
      reconnectionDelay: 1200
    });

    this.socket.on('connect', () => {
      this.connected = true;
      this.myId = this.socket.id;
      if (this.roomCode && this.token) {
        this.socket.emit('room:reconnect', { code: this.roomCode, token: this.token }, (res) => {
          if (res?.ok) {
            this.myId = this.socket.id;
            this.handlers.onRoomState?.(res.state);
          }
        });
      }
      this.handlers.onConnectionChange?.(true);
    });

    this.socket.on('disconnect', () => {
      this.connected = false;
      this.handlers.onConnectionChange?.(false);
    });

    this.socket.on('room:state', (state) => {
      this.roomCode = state.code;
      this.hostId = state.hostId;
      this.handlers.onRoomState?.(state);
    });

    this.socket.on('game:started', (state) => this.handlers.onGameStarted?.(state));
    this.socket.on('player:moved', (data) => this.handlers.onPlayerMoved?.(data));
    this.socket.on('yuna:state', (snapshot) => this.handlers.onYunaState?.(snapshot));
    this.socket.on('door:updated', (data) => this.handlers.onDoorUpdated?.(data));
    this.socket.on('item:collected', (data) => this.handlers.onItemCollected?.(data));
    this.socket.on('puzzle:updated', (data) => this.handlers.onPuzzleUpdated?.(data));
    this.socket.on('player:caught', (data) => this.handlers.onPlayerCaught?.(data));
    this.socket.on('game:ended', (data) => this.handlers.onGameEnded?.(data));
    this.socket.on('game:toast', (data) => this.handlers.onToast?.(data.message));
  }

  createRoom(name, cb) {
    this.socket.emit('room:create', { name }, (res) => {
      if (res?.ok) {
        this.roomCode = res.state.code;
        this.token = res.token;
        this.hostId = res.state.hostId;
        this.myId = this.socket.id;
      }
      cb?.(res);
    });
  }

  joinRoom(code, name, cb) {
    this.socket.emit('room:join', { code, name }, (res) => {
      if (res?.ok) {
        this.roomCode = res.state.code;
        this.token = res.token;
        this.hostId = res.state.hostId;
        this.myId = this.socket.id;
      }
      cb?.(res);
    });
  }

  startGame(cb) {
    this.socket?.emit('game:start', {}, cb);
  }

  sendPlayerState(player, yaw, pitch, dt) {
    if (!this.socket || !this.connected) return;
    this._sendAccum += dt;
    if (this._sendAccum < 0.065) return; // ~15 Hz hemat kuota Android
    this._sendAccum = 0;

    this.socket.emit('player:update', {
      x: Number(player.position.x.toFixed(2)),
      z: Number(player.position.z.toFixed(2)),
      yaw: Number(yaw.toFixed(3)),
      pitch: Number(pitch.toFixed(3)),
      crouching: player.isCrouching,
      sprinting: player.isSprinting,
      hiding: player.isHiding,
      flashlightOn: player.flashlightOn
    });
  }

  interactDoor(doorId) {
    this.socket?.emit('door:interact', { doorId });
  }

  collectItem(itemId) {
    this.socket?.emit('item:collect', { itemId });
  }

  installFuse() {
    this.socket?.emit('puzzle:fuse');
  }

  reportEscape() {
    this.socket?.emit('player:escape');
  }

  isHost() {
    return Boolean(this.myId && this.hostId && this.myId === this.hostId);
  }

  leave() {
    this.roomCode = null;
    this.token = null;
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
    this.connected = false;
  }
}
