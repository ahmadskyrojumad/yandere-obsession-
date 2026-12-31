import * as THREE from 'three';
import { FirstPersonCamera } from './camera.js';
import { Player } from './player.js';
import { InputController } from './controls.js';
import { SchoolWorld } from './world.js';
import { YunaCharacter } from './yuna.js';
import { HorrorAudio } from './audio.js';
import { MultiplayerClient } from './multiplayer.js';
import { GameUI } from './ui.js';

const ITEM_LABELS = {
  key_library: 'Kunci Perpustakaan',
  key_storage: 'Kunci Gudang',
  key_exit: 'Kunci Gerbang',
  fuse_1: 'Sekering #1',
  fuse_2: 'Sekering #2'
};

class GameApp {
  constructor() {
    this.container = document.getElementById('game-container');
    this.ui = new GameUI();
    this.audio = new HorrorAudio();
    this.clock = new THREE.Clock();

    this.mode = 'lobby'; // lobby | solo | multiplayer
    this.started = false;
    this.fusesInstalled = 0;
    this.powerRestored = false;
    this.remotePlayers = new Map();
    this.nearestInteractable = null;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x050508);
    this.scene.fog = new THREE.FogExp2(0x050508, 0.082);

    this.camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.08, 60);
    this.scene.add(this.camera);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.container.appendChild(this.renderer.domElement);

    this.scene.add(new THREE.AmbientLight(0x23273d, 0.72));

    this.world = new SchoolWorld(this.scene);
    this.yuna = new YunaCharacter(this.scene);
    this.fpCamera = new FirstPersonCamera(this.camera);
    this.player = new Player(this.camera);

    this.input = new InputController({
      onLook: (dx, dy) => {
        if (!this.started) return;
        this.fpCamera.rotate(dx, dy);
      },
      onSprintToggle: (active) => {
        if (active && this.player.isCrouching) this.player.setCrouch(false);
        if (active && this.player.isHiding) this.input.setSprintState(false);
      },
      onCrouch: () => {
        const crouched = this.player.toggleCrouch();
        if (crouched) this.input.setSprintState(false);
      },
      onFlashlight: () => {
        const on = this.player.toggleFlashlight();
        if (!on && this.player.battery <= 0.1) this.ui.showToast('Baterai senter habis!');
      },
      onInteract: () => this.handleInteract(),
      onHide: () => this.handleHide()
    });

    this.mp = new MultiplayerClient({
      onConnectionChange: (ok) => {
        if (!ok && this.mode === 'multiplayer') {
          this.ui.showToast('Koneksi terputus, mencoba reconnect...');
        }
      },
      onRoomState: (state) => {
        this._syncRoomState(state);
        if (!this.started) {
          this.ui.showWaitingRoom(state, this.mp.myId);
        }
      },
      onGameStarted: (state) => {
        this._syncRoomState(state);
        this.startPlaying('multiplayer');
      },
      onPlayerMoved: (data) => this._updateRemotePlayer(data),
      onYunaState: (snap) => this.yuna.applyServerState(snap),
      onDoorUpdated: ({ door, by, unlocked }) => {
        this.world.syncDoorState(door);
        this.audio.playDoor();
        if (unlocked) this.ui.showToast(`${by} membuka kunci pintu!`);
      },
      onItemCollected: ({ itemId, label, by, playerId }) => {
        if (itemId.startsWith('battery_')) {
          this.world.collectItemVisual(itemId);
          if (playerId === this.mp.myId) {
            this.player.rechargeBattery(50);
            this.audio.playPickup();
            this.ui.showToast('Baterai senter +50%!');
          }
          return;
        }
        this.world.collectItemVisual(itemId);
        if (playerId === this.mp.myId) {
          this.player.inventory.push(itemId);
          this.ui.updateInventory(this.player.inventory.map((id) => ITEM_LABELS[id] || id));
        }
        this.audio.playPickup();
        this.ui.showToast(`${by} mengambil ${label}`);
      },
      onPuzzleUpdated: ({ fusesInstalled, powerRestored, by }) => {
        this.fusesInstalled = fusesInstalled;
        this.powerRestored = powerRestored;
        this.world.setPowerRestored(powerRestored);
        this.ui.updateObjective(fusesInstalled, powerRestored);
        this.ui.showToast(powerRestored ? 'Listrik hidup! Gerbang bisa dibuka.' : `${by} memasang sekering (${fusesInstalled}/2)`);
      },
      onPlayerCaught: ({ playerId, name }) => {
        if (playerId === this.mp.myId) {
          this.player.isAlive = false;
          this.audio.playJumpscare();
          this.ui.triggerJumpscare(1800);
          this.fpCamera.setShake(0.45);
        } else {
          this.ui.showToast(`${name} tertangkap oleh Yuna!`);
        }
      },
      onGameEnded: ({ ending }) => {
        this.started = false;
        this.ui.showEnding(ending);
      },
      onToast: (msg) => this.ui.showToast(msg)
    });

    this._bindLobbyUI();
    window.addEventListener('resize', () => this.onResize());

    this._loop = this._loop.bind(this);
    requestAnimationFrame(this._loop);
  }

  _bindLobbyUI() {
    const nameInput = document.getElementById('player-name');
    const urlInput = document.getElementById('server-url');
    const codeInput = document.getElementById('room-code-input');

    // Auto-fill origin if hosted on Node.js server
    if (window.location.protocol.startsWith('http') && !window.location.hostname.includes('localhost')) {
      urlInput.value = window.location.origin;
    }

    document.getElementById('btn-create-room').addEventListener('click', () => {
      try {
        this.ui.setLobbyStatus('Menghubungkan ke server...');
        this.mp.connect(urlInput.value || window.location.origin);
        this.mp.createRoom(nameInput.value.trim() || 'Siswa', (res) => {
          if (res?.ok) {
            this.ui.setLobbyStatus('');
            this.ui.showWaitingRoom(res.state, this.mp.myId);
          } else {
            this.ui.setLobbyStatus(res?.error || 'Gagal membuat room.');
          }
        });
      } catch (err) {
        this.ui.setLobbyStatus(err.message);
      }
    });

    document.getElementById('btn-join-room').addEventListener('click', () => {
      const code = codeInput.value.trim().toUpperCase();
      if (!code) {
        this.ui.setLobbyStatus('Masukkan kode room terlebih dahulu.');
        return;
      }
      try {
        this.ui.setLobbyStatus('Bergabung ke room...');
        this.mp.connect(urlInput.value || window.location.origin);
        this.mp.joinRoom(code, nameInput.value.trim() || 'Siswa', (res) => {
          if (res?.ok) {
            this.ui.setLobbyStatus('');
            this.ui.showWaitingRoom(res.state, this.mp.myId);
          } else {
            this.ui.setLobbyStatus(res?.error || 'Kode room tidak valid.');
          }
        });
      } catch (err) {
        this.ui.setLobbyStatus(err.message);
      }
    });

    document.getElementById('btn-start-game').addEventListener('click', () => {
      this.mp.startGame((res) => {
        if (res && !res.ok) this.ui.setLobbyStatus(res.error);
      });
    });

    document.getElementById('btn-leave-room').addEventListener('click', () => {
      this.mp.leave();
      this.ui.showLobbySetup();
    });

    document.getElementById('btn-solo').addEventListener('click', () => {
      this.startPlaying('solo');
    });

    document.getElementById('btn-reload').addEventListener('click', () => {
      window.location.reload();
    });
  }

  startPlaying(mode) {
    this.mode = mode;
    this.started = true;
    this.audio.init();
    this.ui.showGame();
    this.clock.getDelta();
    this.ui.updateObjective(this.fusesInstalled, this.powerRestored);
    const el = document.documentElement;
    if (el.requestFullscreen) el.requestFullscreen().catch(() => {});
  }

  _syncRoomState(state) {
    this.fusesInstalled = state.fusesInstalled;
    this.powerRestored = state.powerRestored;
    this.world.setPowerRestored(state.powerRestored);
    this.ui.updateObjective(state.fusesInstalled, state.powerRestored);

    for (const d of Object.values(state.doors)) this.world.syncDoorState(d);
    for (const it of Object.values(state.items)) {
      if (it.collected) this.world.collectItemVisual(it.id);
    }

    const activeIds = new Set();
    for (const p of state.players) {
      if (p.id === this.mp.myId) continue;
      activeIds.add(p.id);
      this._updateRemotePlayer(p);
    }
    for (const [id, mesh] of this.remotePlayers.entries()) {
      if (!activeIds.has(id)) {
        this.scene.remove(mesh);
        this.remotePlayers.delete(id);
      }
    }
  }

  _updateRemotePlayer(data) {
    if (data.id === this.mp.myId) return;
    let avatar = this.remotePlayers.get(data.id);
    if (!avatar) {
      avatar = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.24, 0.9, 6, 10),
        new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.7 })
      );
      body.position.y = 0.85;
      avatar.add(body);
      const head = new THREE.Mesh(
        new THREE.SphereGeometry(0.2, 10, 10),
        new THREE.MeshStandardMaterial({ color: 0xf1d6c8, roughness: 0.8 })
      );
      head.position.y = 1.56;
      avatar.add(head);
      this.scene.add(avatar);
      this.remotePlayers.set(data.id, avatar);
    }
    avatar.position.set(data.x, 0, data.z);
    avatar.rotation.y = data.yaw;
    avatar.scale.y = data.crouching ? 0.65 : 1;
    avatar.visible = !data.hiding;
  }

  handleInteract() {
    if (!this.started || !this.player.isAlive) return;
    const target = this.world.findNearestInteractable(this.player.position);
    if (!target) {
      this.ui.showToast('Tidak ada objek interaksi di dekatmu.');
      return;
    }

    if (this.mode === 'multiplayer') {
      if (target.type === 'door') this.mp.interactDoor(target.id);
      else if (target.type === 'item') this.mp.collectItem(target.id);
      else if (target.type === 'fuse_panel') this.mp.installFuse();
      return;
    }

    // Solo exploration mode
    if (target.type === 'item') {
      this.world.collectItemVisual(target.id);
      this.audio.playPickup();
      if (target.id.startsWith('battery_')) {
        this.player.rechargeBattery(50);
        this.ui.showToast('Baterai senter +50%!');
      } else {
        this.player.inventory.push(target.id);
        this.ui.updateInventory(this.player.inventory.map((id) => ITEM_LABELS[id] || id));
        this.ui.showToast(`Mengambil ${ITEM_LABELS[target.id] || target.id}`);
      }
    } else if (target.type === 'door') {
      const door = this.world.doors.get(target.id);
      if (door.locked) {
        if (door.id === 'door_exit' && !this.powerRestored) {
          this.ui.showToast('Pasang 2 sekering di panel listrik dulu!');
          return;
        }
        if (door.keyId && !this.player.inventory.includes(door.keyId)) {
          this.ui.showToast(`Butuh ${ITEM_LABELS[door.keyId] || 'kunci'}!`);
          return;
        }
        door.locked = false;
      }
      door.open = !door.open;
      this.world.syncDoorState(door);
      this.audio.playDoor();
    } else if (target.type === 'fuse_panel') {
      const idx = this.player.inventory.findIndex((id) => id.startsWith('fuse_'));
      if (idx === -1) {
        this.ui.showToast('Kamu belum membawa sekering.');
        return;
      }
      this.player.inventory.splice(idx, 1);
      this.fusesInstalled += 1;
      if (this.fusesInstalled >= 2) this.powerRestored = true;
      this.world.setPowerRestored(this.powerRestored);
      this.ui.updateInventory(this.player.inventory.map((id) => ITEM_LABELS[id] || id));
      this.ui.updateObjective(this.fusesInstalled, this.powerRestored);
      this.ui.showToast(this.powerRestored ? 'Listrik hidup!' : `Sekering terpasang (${this.fusesInstalled}/2)`);
    }
  }

  handleHide() {
    if (!this.started || !this.player.isAlive) return;
    if (!this.player.isHiding && !this.world.isNearHidingSpot(this.player.position)) {
      this.ui.showToast('Dekati loker besi untuk bersembunyi!');
      return;
    }
    const next = !this.player.isHiding;
    this.player.setHiding(next);
    this.input.setSprintState(false);
    this.ui.showToast(next ? 'Bersembunyi di dalam loker' : 'Keluar dari loker');
  }

  onResize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  _loop() {
    requestAnimationFrame(this._loop);
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const elapsed = this.clock.elapsedTime;

    this.world.update(dt, elapsed);

    if (this.started) {
      const move = this.input.getMovement();
      this.player.update(move.x, move.y, this.input.wantsSprint(), this.fpCamera.yaw, this.world.colliders, dt);
      if (this.player.exhausted) this.input.setSprintState(false);

      if (this.mode === 'solo') {
        this.yuna.updateLocalDemo(this.player.position, dt);
      } else if (this.mode === 'multiplayer') {
        this.mp.sendPlayerState(this.player, this.fpCamera.yaw, this.fpCamera.pitch, dt);
      }

      this.yuna.update(dt);
      const yunaDist = this.yuna.getDistanceTo(this.player.position);
      this.audio.update(this.player, yunaDist, dt);

      const near = this.world.findNearestInteractable(this.player.position);
      this.ui.setPrompt(near ? `[E] ${near.label}` : '');
      this.ui.updateStats(this.player, this.yuna.state, yunaDist);

      // Check exit trigger
      const exitDoor = this.world.doors.get('door_exit');
      if (exitDoor && exitDoor.open && this.player.position.z < -18.0) {
        if (this.mode === 'multiplayer') {
          this.mp.reportEscape();
        } else {
          this.started = false;
          this.ui.showEnding('TRUE_ENDING');
        }
      }
    }

    this.fpCamera.update(
      this.player.position,
      this.player.currentEyeHeight,
      this.player.isMoving,
      this.player.isSprinting,
      this.player.isCrouching,
      dt
    );

    this.renderer.render(this.scene, this.camera);
  }
}

new GameApp();
