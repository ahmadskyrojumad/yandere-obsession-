import * as THREE from 'three';

// Stylized 3D anime-inspired character model for Yuna (zero external GLB needed)
export class YunaCharacter {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.targetPos = new THREE.Vector3(0, 0, -15);
    this.targetYaw = 0;
    this.state = 'patrol';
    this.animClock = 0;

    this._buildModel();
    this.group.position.copy(this.targetPos);
    this.scene.add(this.group);
  }

  _buildModel() {
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xf4e1dc, roughness: 0.72 });
    const hairMat = new THREE.MeshStandardMaterial({ color: 0x15101b, roughness: 0.55 });
    const uniformMat = new THREE.MeshStandardMaterial({ color: 0x1c2540, roughness: 0.78 });
    const shirtMat = new THREE.MeshStandardMaterial({ color: 0xe6e4ea, roughness: 0.8 });
    const ribbonMat = new THREE.MeshStandardMaterial({ color: 0xa60e2a, emissive: 0x2a020a, roughness: 0.5 });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff1e42 });

    // Legs
    const legGeo = new THREE.BoxGeometry(0.16, 0.72, 0.16);
    this.leftLeg = new THREE.Mesh(legGeo, skinMat);
    this.leftLeg.position.set(-0.11, 0.36, 0);
    this.rightLeg = new THREE.Mesh(legGeo, skinMat);
    this.rightLeg.position.set(0.11, 0.36, 0);
    this.group.add(this.leftLeg, this.rightLeg);

    // Pleated Skirt
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.33, 0.34, 12), uniformMat);
    skirt.position.y = 0.76;
    this.group.add(skirt);

    // Torso (Japanese sailor uniform)
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.48, 0.22), shirtMat);
    torso.position.y = 1.15;
    this.group.add(torso);

    const collar = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.12, 0.24), uniformMat);
    collar.position.y = 1.35;
    this.group.add(collar);

    const ribbon = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.14, 0.05), ribbonMat);
    ribbon.position.set(0, 1.24, 0.13);
    this.group.add(ribbon);

    // Arms
    const armGeo = new THREE.BoxGeometry(0.11, 0.5, 0.11);
    this.leftArm = new THREE.Mesh(armGeo, shirtMat);
    this.leftArm.position.set(-0.26, 1.14, 0);
    this.rightArm = new THREE.Mesh(armGeo, shirtMat);
    this.rightArm.position.set(0.26, 1.14, 0);
    this.group.add(this.leftArm, this.rightArm);

    // Head
    this.head = new THREE.Group();
    this.head.position.set(0, 1.56, 0);

    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.19, 14, 12), skinMat);
    this.head.add(skull);

    // Glowing red yandere eyes
    const eyeGeo = new THREE.SphereGeometry(0.026, 8, 8);
    const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
    leftEye.position.set(-0.068, 0.01, 0.168);
    const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
    rightEye.position.set(0.068, 0.01, 0.168);
    this.head.add(leftEye, rightEye);

    // Long dark hair (top + back + side bangs)
    const hairTop = new THREE.Mesh(new THREE.SphereGeometry(0.21, 14, 10), hairMat);
    hairTop.position.set(0, 0.04, -0.02);
    this.head.add(hairTop);

    this.hairBack = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.78, 0.14), hairMat);
    this.hairBack.position.set(0, -0.34, -0.15);
    this.head.add(this.hairBack);

    const bangL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.34, 0.08), hairMat);
    bangL.position.set(-0.15, -0.08, 0.1);
    const bangR = bangL.clone();
    bangR.position.x = 0.15;
    this.head.add(bangL, bangR);

    this.group.add(this.head);

    // Subtle crimson aura light
    this.aura = new THREE.PointLight(0xd90429, 0.85, 5.5);
    this.aura.position.set(0, 1.45, 0.3);
    this.group.add(this.aura);
  }

  applyServerState(snapshot) {
    this.targetPos.set(snapshot.x, 0, snapshot.z);
    this.targetYaw = snapshot.yaw;
    this.state = snapshot.state || 'patrol';
  }

  updateLocalDemo(playerPos, dt) {
    // Simple solo preview patrol when user clicks Offline Exploration
    this.animClock += dt;
    const tx = Math.sin(this.animClock * 0.16) * 2.2;
    const tz = Math.cos(this.animClock * 0.12) * 10 - 3;
    const dx = tx - this.targetPos.x;
    const dz = tz - this.targetPos.z;
    this.targetPos.set(tx, 0, tz);
    this.targetYaw = Math.atan2(dx, dz);
    this.state = Math.hypot(playerPos.x - tx, playerPos.z - tz) < 7.5 ? 'search' : 'patrol';
  }

  update(dt) {
    const lerp = Math.min(1, dt * 8);
    this.group.position.lerp(this.targetPos, lerp);

    let angleDiff = this.targetYaw - this.group.rotation.y;
    while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
    while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
    this.group.rotation.y += angleDiff * lerp;

    const isChase = this.state === 'chase';
    const isSearch = this.state === 'search';
    const speed = isChase ? 14 : isSearch ? 2.5 : 6.5;
    this.animClock += dt * speed;

    const swing = isSearch ? 0.08 : isChase ? 0.72 : 0.38;
    this.leftLeg.rotation.x = Math.sin(this.animClock) * swing;
    this.rightLeg.rotation.x = -Math.sin(this.animClock) * swing;
    this.leftArm.rotation.x = isChase ? -0.9 + Math.sin(this.animClock) * 0.25 : -Math.sin(this.animClock) * swing;
    this.rightArm.rotation.x = isChase ? -1.1 - Math.sin(this.animClock) * 0.25 : Math.sin(this.animClock) * swing;

    // Creepy head tilt during search/chase
    this.head.rotation.z = isChase ? 0.22 : isSearch ? Math.sin(this.animClock) * 0.28 : 0.05;
    this.hairBack.rotation.x = isChase ? 0.28 : 0.08 + Math.abs(Math.sin(this.animClock)) * 0.08;
    this.aura.intensity = isChase ? 2.2 : 0.85;
  }

  getDistanceTo(pos) {
    return Math.hypot(this.group.position.x - pos.x, this.group.position.z - pos.z);
  }
}
