export class GameUI {
  constructor() {
    this.startScreen = document.getElementById('start-screen');
    this.lobbySetup = document.getElementById('lobby-setup');
    this.lobbyWaiting = document.getElementById('lobby-waiting');
    this.lobbyStatus = document.getElementById('lobby-status');
    this.displayRoomCode = document.getElementById('display-room-code');
    this.playerList = document.getElementById('player-list');
    this.btnStartGame = document.getElementById('btn-start-game');

    this.endingScreen = document.getElementById('ending-screen');
    this.endingTag = document.getElementById('ending-tag');
    this.endingTitle = document.getElementById('ending-title');
    this.endingDesc = document.getElementById('ending-desc');

    this.jumpscareOverlay = document.getElementById('jumpscare-overlay');
    this.hud = document.getElementById('hud');
    this.touchControls = document.getElementById('touch-controls');

    this.staminaFill = document.getElementById('stamina-fill');
    this.batteryFill = document.getElementById('battery-fill');
    this.batteryText = document.getElementById('battery-text');
    this.objectiveBox = document.getElementById('objective-box');
    this.statusBadge = document.getElementById('status-badge');
    this.yunaBadge = document.getElementById('yuna-badge');
    this.inventoryList = document.getElementById('inventory-list');
    this.heartbeatFlash = document.getElementById('heartbeat-flash');
    this.prompt = document.getElementById('interaction-prompt');
    this.toast = document.getElementById('toast');

    this.btnSprint = document.getElementById('btn-sprint');
    this.btnCrouch = document.getElementById('btn-crouch');
    this.btnFlashlight = document.getElementById('btn-flashlight');
    this.btnHide = document.getElementById('btn-hide');
    this._toastTimer = null;
  }

  setLobbyStatus(msg) {
    this.lobbyStatus.textContent = msg || '';
  }

  showWaitingRoom(roomState, myId) {
    this.lobbySetup.classList.add('hidden');
    this.lobbyWaiting.classList.remove('hidden');
    this.displayRoomCode.textContent = roomState.code;
    this.playerList.innerHTML = '';

    for (const p of roomState.players) {
      const row = document.createElement('div');
      row.className = 'player-item';
      const role = p.id === roomState.hostId ? 'HOST' : 'PEMAIN';
      const you = p.id === myId ? ' (Kamu)' : '';
      row.innerHTML = `<span>${p.name}${you}</span><span>${role}</span>`;
      this.playerList.appendChild(row);
    }

    const isHost = roomState.hostId === myId;
    this.btnStartGame.disabled = !isHost;
    this.btnStartGame.textContent = isHost ? 'MULAI PERMAINAN' : 'MENUNGGU HOST...';
  }

  showLobbySetup() {
    this.lobbyWaiting.classList.add('hidden');
    this.lobbySetup.classList.remove('hidden');
    this.endingScreen.classList.add('hidden');
    this.startScreen.classList.remove('hidden');
    this.hud.classList.add('hidden');
    this.touchControls.classList.add('hidden');
  }

  showGame() {
    this.startScreen.classList.add('hidden');
    this.endingScreen.classList.add('hidden');
    this.hud.classList.remove('hidden');
    this.touchControls.classList.remove('hidden');
  }

  updateStats(player, yunaState, yunaDist) {
    this.staminaFill.style.width = `${Math.max(0, Math.min(100, player.stamina))}%`;
    const batt = Math.max(0, Math.min(100, player.battery));
    this.batteryFill.style.width = `${batt}%`;
    this.batteryText.textContent = `${Math.round(batt)}%`;
    this.statusBadge.textContent = player.getStatusLabel();

    const stateMap = {
      patrol: 'PATROLI',
      investigate: 'CURIGA',
      search: 'MENCARI',
      chase: 'MENGEJAR!',
      return: 'KEMBALI'
    };
    this.yunaBadge.textContent = `YUNA: ${stateMap[yunaState] || 'PATROLI'}`;
    this.yunaBadge.classList.toggle('danger', yunaState === 'chase');

    this.heartbeatFlash.style.opacity = yunaDist < 10 ? String((1 - yunaDist / 10) * 0.65) : '0';

    this.btnSprint.classList.toggle('active', player.isSprinting);
    this.btnCrouch.classList.toggle('active', player.isCrouching);
    this.btnFlashlight.classList.toggle('active', player.flashlightOn);
    this.btnHide.classList.toggle('active', player.isHiding);
  }

  updateObjective(fusesInstalled, powerRestored) {
    if (!powerRestored) {
      this.objectiveBox.textContent = `Misi: Pasang 2 Sekering (${fusesInstalled}/2)`;
    } else {
      this.objectiveBox.textContent = 'Listrik Hidup! Cari Kunci Gerbang Keluar.';
    }
  }

  updateInventory(labels) {
    this.inventoryList.innerHTML = '';
    for (const label of labels) {
      const chip = document.createElement('span');
      chip.className = 'inv-chip';
      chip.textContent = label;
      this.inventoryList.appendChild(chip);
    }
  }

  setPrompt(text) {
    if (!text) {
      this.prompt.classList.add('hidden');
      return;
    }
    this.prompt.textContent = text;
    this.prompt.classList.remove('hidden');
  }

  showToast(message, durationMs = 2400) {
    this.toast.textContent = message;
    this.toast.classList.remove('hidden');
    if (this._toastTimer) clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => {
      this.toast.classList.add('hidden');
    }, durationMs);
  }

  triggerJumpscare(durationMs = 1500) {
    this.jumpscareOverlay.classList.remove('hidden');
    setTimeout(() => {
      this.jumpscareOverlay.classList.add('hidden');
    }, durationMs);
  }

  showEnding(ending) {
    this.hud.classList.add('hidden');
    this.touchControls.classList.add('hidden');
    this.endingScreen.classList.remove('hidden');

    if (ending === 'TRUE_ENDING') {
      this.endingTag.textContent = 'TRUE ENDING';
      this.endingTitle.textContent = 'SEMUA SELAMAT';
      this.endingDesc.textContent = 'Seluruh tim berhasil memecahkan teka-teki listrik dan keluar dari sekolah Yuna sebelum terlambat.';
    } else if (ending === 'SURVIVOR_ENDING') {
      this.endingTag.textContent = 'SURVIVOR ENDING';
      this.endingTitle.textContent = 'PELARIAN BERDARAH';
      this.endingDesc.textContent = 'Sebagian pemain berhasil kabur, namun Yuna berhasil menahan yang tertinggal di dalam kegelapan.';
    } else {
      this.endingTag.textContent = 'BAD ENDING • OBSESSION';
      this.endingTitle.textContent = 'SELAMANYA BERSAMA YUNA';
      this.endingDesc.textContent = 'Tidak ada yang berhasil meninggalkan sekolah malam ini. Yuna tersenyum... akhirnya kamu menjadi miliknya.';
    }
  }
}
