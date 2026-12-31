import * as THREE from 'three';

function makeCanvasTexture(drawFn, repeatX = 1, repeatY = 1) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  drawFn(ctx, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  return tex;
}

export class SchoolWorld {
  constructor(scene) {
    this.scene = scene;
    this.colliders = [];
    this.doors = new Map();
    this.items = new Map();
    this.hidingSpots = [];
    this.flickerLights = [];
    this.fusePanel = null;
    this.exitZone = new THREE.Vector3(0, 0, -18.2);
    this._build();
  }

  _build() {
    const floorTex = makeCanvasTexture((ctx, w, h) => {
      ctx.fillStyle = '#25262e';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#14151a';
      ctx.lineWidth = 4;
      ctx.strokeRect(0, 0, w, h);
      ctx.beginPath();
      ctx.moveTo(w / 2, 0); ctx.lineTo(w / 2, h);
      ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2);
      ctx.stroke();
    }, 14, 18);

    const wallTex = makeCanvasTexture((ctx, w, h) => {
      ctx.fillStyle = '#363842';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#2a2c35';
      ctx.fillRect(0, h * 0.62, w, h * 0.38);
      ctx.strokeStyle = '#1a1b22';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, h * 0.62); ctx.lineTo(w, h * 0.62);
      ctx.stroke();
    }, 3, 1);

    const woodTex = makeCanvasTexture((ctx, w, h) => {
      ctx.fillStyle = '#4a3525';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#2b1d12';
      ctx.lineWidth = 3;
      for (let y = 0; y < h; y += 32) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
      }
    }, 1, 1);

    const floorMat = new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.88, metalness: 0.08 });
    const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.92 });
    const ceilMat = new THREE.MeshStandardMaterial({ color: 0x16171d, roughness: 0.96 });
    const woodMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.82 });
    const metalMat = new THREE.MeshStandardMaterial({ color: 0x3b444f, roughness: 0.5, metalness: 0.65 });
    const windowMat = new THREE.MeshStandardMaterial({
      color: 0x1b2a44,
      emissive: 0x0b1526,
      roughness: 0.25,
      metalness: 0.2
    });

    const H = 3.3;

    // Main floor & ceiling (28 x 36 school wing)
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(29, 37), floorMat);
    floor.rotation.x = -Math.PI / 2;
    this.scene.add(floor);

    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(29, 37), ceilMat);
    ceil.rotation.x = Math.PI / 2;
    ceil.position.y = H;
    this.scene.add(ceil);

    const addWall = (w, h, d, x, y, z, mat = wallMat, collide = true) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z);
      this.scene.add(m);
      if (collide) {
        m.updateMatrixWorld();
        this.colliders.push(new THREE.Box3().setFromObject(m));
      }
      return m;
    };

    // Outer perimeter walls
    addWall(0.35, H, 37, -14.5, H / 2, 0);
    addWall(0.35, H, 37, 14.5, H / 2, 0);
    addWall(29, H, 0.35, 0, H / 2, 18.5);
    // North exit wall with doorway gap
    addWall(13.2, H, 0.35, -7.9, H / 2, -18.5);
    addWall(13.2, H, 0.35, 7.9, H / 2, -18.5);
    addWall(2.8, 0.8, 0.35, 0, H - 0.4, -18.5);

    // West corridor divider (x = -3.4) with gaps for Class (-3.4, 8) and Library (-3.4, -8)
    addWall(0.28, H, 9.0, -3.4, H / 2, 14.0);
    addWall(0.28, H, 13.0, -3.4, H / 2, 0.0);
    addWall(0.28, H, 9.0, -3.4, H / 2, -14.0);
    // Lintels over doors
    addWall(0.28, 0.85, 2.2, -3.4, H - 0.425, 8.0);
    addWall(0.28, 0.85, 2.2, -3.4, H - 0.425, -8.0);
    // Divider between Classroom & Library
    addWall(11.1, H, 0.25, -9.0, H / 2, 0);

    // East corridor divider (x = 3.4) with gaps for Teacher (8), Toilet (-4), Storage (-14)
    addWall(0.28, H, 9.0, 3.4, H / 2, 14.0);
    addWall(0.28, H, 9.8, 3.4, H / 2, 2.0);
    addWall(0.28, H, 7.8, 3.4, H / 2, -9.0);
    addWall(0.28, H, 3.4, 3.4, H / 2, -16.8);
    // Lintels
    addWall(0.28, 0.85, 2.2, 3.4, H - 0.425, 8.0);
    addWall(0.28, 0.85, 2.2, 3.4, H - 0.425, -4.0);
    addWall(0.28, 0.85, 2.2, 3.4, H - 0.425, -14.0);
    // Room dividers east
    addWall(11.1, H, 0.25, 9.0, H / 2, 1.5);
    addWall(11.1, H, 0.25, 9.0, H / 2, -9.5);

    // Interactive Doors
    this._createDoor('door_class', 'Pintu Ruang Kelas', -3.4, 8.0, Math.PI / 2, woodMat, false);
    this._createDoor('door_library', 'Pintu Perpustakaan', -3.4, -8.0, Math.PI / 2, woodMat, true, 'key_library');
    this._createDoor('door_teacher', 'Pintu Ruang Guru', 3.4, 8.0, Math.PI / 2, woodMat, false);
    this._createDoor('door_toilet', 'Pintu Toilet', 3.4, -4.0, Math.PI / 2, metalMat, false);
    this._createDoor('door_storage', 'Pintu Gudang', 3.4, -14.0, Math.PI / 2, metalMat, true, 'key_storage');
    this._createDoor('door_exit', 'Gerbang Keluar Sekolah', 0, -18.3, 0, metalMat, true, 'key_exit');

    // Classroom desks & blackboard (West South)
    addWall(4.2, 1.25, 0.1, -9.5, 1.65, 18.2, new THREE.MeshStandardMaterial({ color: 0x162b1f, roughness: 0.9 }), false);
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 3; c++) {
        addWall(1.2, 0.72, 0.7, -11.5 + c * 2.8, 0.36, 12.5 - r * 3.8, woodMat);
      }
    }

    // Library bookshelves (West North)
    for (let i = 0; i < 3; i++) {
      addWall(0.6, 2.3, 5.2, -11.8 + i * 3.1, 1.15, -9.5, woodMat);
    }

    // Teacher's room desk (East South)
    addWall(3.2, 0.8, 1.3, 9.5, 0.4, 11.5, woodMat);
    addWall(1.8, 2.0, 0.7, 13.0, 1.0, 14.5, metalMat);

    // Toilet stalls (East Mid)
    addWall(2.6, 2.1, 0.15, 12.8, 1.05, -2.5, metalMat);
    addWall(2.6, 2.1, 0.15, 12.8, 1.05, -5.8, metalMat);

    // Decorative staircase silhouette at south end of corridor
    for (let s = 0; s < 5; s++) {
      addWall(2.8, 0.25, 0.55, 0, 0.125 + s * 0.25, 17.9 - s * 0.35, metalMat, false);
    }

    // Windows along outer west/east walls
    [-12, 4, 12].forEach((z) => {
      addWall(0.12, 1.3, 2.4, -14.28, 1.75, z, windowMat, false);
      addWall(0.12, 1.3, 2.4, 14.28, 1.75, z, windowMat, false);
    });

    // Hiding Lockers
    this._createLocker(-2.75, 12.2, Math.PI / 2, metalMat);
    this._createLocker(2.75, 1.2, -Math.PI / 2, metalMat);
    this._createLocker(-2.75, -13.5, Math.PI / 2, metalMat);

    // Fuse Panel in corridor near North Exit
    const panel = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, 1.2, 0.28),
      new THREE.MeshStandardMaterial({ color: 0x2f3b32, emissive: 0x1a0909, roughness: 0.5, metalness: 0.7 })
    );
    panel.position.set(2.85, 1.45, -17.2);
    this.scene.add(panel);
    this.fusePanel = {
      mesh: panel,
      position: panel.position.clone(),
      label: 'Panel Listrik Sekolah'
    };

    // Collectible Items
    this._createItem('fuse_1', 'Sekering Panel #1', -9.2, 1.0, 12.5, 0xffc83d);
    this._createItem('key_library', 'Kunci Perpustakaan', 9.5, 0.95, 11.5, 0x62d2ff);
    this._createItem('fuse_2', 'Sekering Panel #2', -10.3, 0.9, -14.5, 0xffc83d);
    this._createItem('key_storage', 'Kunci Gudang', 11.5, 0.9, -4.2, 0x62d2ff);
    this._createItem('key_exit', 'Kunci Gerbang Keluar', 10.2, 0.9, -14.5, 0xff4d6d);
    this._createItem('battery_1', 'Baterai Senter', -1.8, 0.45, 5.2, 0x72ef87);
    this._createItem('battery_2', 'Baterai Senter', 11.0, 0.45, 6.2, 0x72ef87);

    // Ceiling fluorescent lights
    const lightPositions = [
      { x: 0, z: 14, flicker: false },
      { x: 0, z: 4, flicker: true },
      { x: 0, z: -6, flicker: false },
      { x: 0, z: -15, flicker: true },
      { x: -8.5, z: 9, flicker: false },
      { x: -8.5, z: -8, flicker: true },
      { x: 8.5, z: 9, flicker: false },
      { x: 8.5, z: -14, flicker: false }
    ];
    lightPositions.forEach((lp) => {
      const tube = new THREE.Mesh(
        new THREE.BoxGeometry(1.3, 0.06, 0.16),
        new THREE.MeshBasicMaterial({ color: lp.flicker ? 0xd0e2ff : 0x6f7f96 })
      );
      tube.position.set(lp.x, H - 0.06, lp.z);
      this.scene.add(tube);

      const light = new THREE.PointLight(0x9fb8db, lp.flicker ? 2.1 : 1.0, 12, 2);
      light.position.set(lp.x, H - 0.35, lp.z);
      this.scene.add(light);

      if (lp.flicker) this.flickerLights.push({ light, tube });
    });

    // Exit red glow sign
    const exitSign = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 0.28, 0.08),
      new THREE.MeshBasicMaterial({ color: 0xff2244 })
    );
    exitSign.position.set(0, 2.75, -18.1);
    this.scene.add(exitSign);
  }

  _createDoor(id, label, x, z, rotY, mat, locked = false, keyId = null) {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0, z);
    pivot.rotation.y = rotY;

    const mesh = new THREE.Mesh(new THREE.BoxGeometry(2.05, 2.4, 0.12), mat);
    mesh.position.set(0, 1.2, 0);
    pivot.add(mesh);

    const knob = new THREE.Mesh(
      new THREE.SphereGeometry(0.065, 8, 8),
      new THREE.MeshStandardMaterial({ color: locked ? 0xff4d6d : 0xf4c95d, metalness: 0.8 })
    );
    knob.position.set(0.76, 1.05, 0.09);
    pivot.add(knob);

    this.scene.add(pivot);
    const box = new THREE.Box3().setFromObject(mesh);
    this.colliders.push(box);

    this.doors.set(id, {
      id,
      label,
      pivot,
      mesh,
      knob,
      collider: box,
      baseRotY: rotY,
      open: false,
      locked,
      keyId,
      targetAngle: 0
    });
  }

  _createLocker(x, z, rotY, mat) {
    const locker = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.15, 0.72), mat);
    locker.position.set(x, 1.075, z);
    locker.rotation.y = rotY;
    this.scene.add(locker);
    locker.updateMatrixWorld();
    this.colliders.push(new THREE.Box3().setFromObject(locker));
    this.hidingSpots.push({ position: new THREE.Vector3(x, 0, z) });
  }

  _createItem(id, label, x, y, z, color) {
    const geom = id.startsWith('key_')
      ? new THREE.TorusGeometry(0.14, 0.04, 8, 16)
      : id.startsWith('fuse_')
        ? new THREE.CylinderGeometry(0.07, 0.07, 0.28, 10)
        : new THREE.BoxGeometry(0.16, 0.26, 0.16);
    const mat = new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.55,
      roughness: 0.35
    });
    const mesh = new THREE.Mesh(geom, mat);
    mesh.position.set(x, y, z);
    this.scene.add(mesh);
    this.items.set(id, { id, label, mesh, baseY: y, collected: false });
  }

  syncDoorState(doorData) {
    const door = this.doors.get(doorData.id);
    if (!door) return;
    door.open = Boolean(doorData.open);
    door.locked = Boolean(doorData.locked);
    door.targetAngle = door.open ? Math.PI * 0.48 : 0;
    door.knob.material.color.setHex(door.locked ? 0xff4d6d : 0x72ef87);
    if (door.open) {
      door.collider.makeEmpty();
    } else {
      door.pivot.updateMatrixWorld(true);
      door.collider.setFromObject(door.mesh);
    }
  }

  collectItemVisual(itemId) {
    const item = this.items.get(itemId);
    if (!item) return;
    item.collected = true;
    item.mesh.visible = false;
  }

  setPowerRestored(restored) {
    if (this.fusePanel) {
      this.fusePanel.mesh.material.emissive.setHex(restored ? 0x16a34a : 0x3b0909);
    }
  }

  update(dt, elapsed) {
    // Animate flickering lights
    for (const item of this.flickerLights) {
      const wave = Math.sin(elapsed * 8.5) * Math.sin(elapsed * 21);
      const bright = wave > -0.78;
      item.light.intensity = bright ? 2.1 : 0.22;
      item.tube.material.color.setHex(bright ? 0xd2e4ff : 0x262933);
    }

    // Smooth door swing
    for (const door of this.doors.values()) {
      const desired = door.baseRotY + door.targetAngle;
      door.pivot.rotation.y += (desired - door.pivot.rotation.y) * Math.min(1, dt * 6);
    }

    // Floating bob on collectibles
    for (const item of this.items.values()) {
      if (item.collected) continue;
      item.mesh.rotation.y += dt * 1.4;
      item.mesh.position.y = item.baseY + Math.sin(elapsed * 2.5 + item.mesh.position.x) * 0.06;
    }
  }

  findNearestInteractable(playerPos, maxDist = 2.4) {
    let best = null;
    let bestDist = maxDist;

    for (const item of this.items.values()) {
      if (item.collected) continue;
      const d = Math.hypot(playerPos.x - item.mesh.position.x, playerPos.z - item.mesh.position.z);
      if (d < bestDist) {
        bestDist = d;
        best = { type: 'item', id: item.id, label: `Ambil ${item.label}` };
      }
    }

    for (const door of this.doors.values()) {
      const d = Math.hypot(playerPos.x - door.pivot.position.x, playerPos.z - door.pivot.position.z);
      if (d < bestDist) {
        bestDist = d;
        const action = door.locked ? 'Buka Kunci' : door.open ? 'Tutup' : 'Buka';
        best = { type: 'door', id: door.id, label: `${action} ${door.label}` };
      }
    }

    if (this.fusePanel) {
      const d = Math.hypot(playerPos.x - this.fusePanel.position.x, playerPos.z - this.fusePanel.position.z);
      if (d < bestDist) {
        bestDist = d;
        best = { type: 'fuse_panel', id: 'fuse_panel', label: 'Pasang Sekering di Panel Listrik' };
      }
    }

    return best;
  }

  isNearHidingSpot(playerPos) {
    for (const spot of this.hidingSpots) {
      if (Math.hypot(playerPos.x - spot.position.x, playerPos.z - spot.position.z) < 2.1) {
        return true;
      }
    }
    return false;
  }
}
