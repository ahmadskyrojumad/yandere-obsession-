import * as THREE from 'three';

export class Player {
  constructor(camera) {
    this.camera = camera;
    this.position = new THREE.Vector3(0, 0, 16);
    this.radius = 0.36;

    this.standingHeight = 1.62;
    this.crouchingHeight = 0.96;
    this.currentEyeHeight = this.standingHeight;

    this.walkSpeed = 3.2;
    this.sprintSpeed = 5.4;
    this.crouchSpeed = 1.85;

    this.stamina = 100;
    this.maxStamina = 100;
    this.exhausted = false;

    this.isCrouching = false;
    this.isSprinting = false;
    this.isHiding = false;
    this.isMoving = false;
    this.isAlive = true;
    this.inventory = [];

    this.flashlightOn = true;
    this.battery = 100;
    this.maxBattery = 100;
    this.baseIntensity = 20;

    this.flashlight = new THREE.SpotLight(0xfff1d6, this.baseIntensity, 24, Math.PI / 4.2, 0.52, 1.3);
    this.flashlight.position.set(0.14, -0.1, 0);
    this.flashlight.castShadow = false;

    this.flashlightTarget = new THREE.Object3D();
    this.flashlightTarget.position.set(0, -0.05, -5);

    this.camera.add(this.flashlight);
    this.camera.add(this.flashlightTarget);
    this.flashlight.target = this.flashlightTarget;

    this._forward = new THREE.Vector3();
    this._right = new THREE.Vector3();
    this._moveDir = new THREE.Vector3();
    this._flickerClock = 0;
  }

  setFlashlight(on) {
    if (on && this.battery <= 0.1) {
      this.flashlightOn = false;
      this.flashlight.intensity = 0;
      return false;
    }
    this.flashlightOn = Boolean(on);
    this.flashlight.intensity = this.flashlightOn ? this.baseIntensity : 0;
    return this.flashlightOn;
  }

  toggleFlashlight() {
    return this.setFlashlight(!this.flashlightOn);
  }

  setCrouch(crouching) {
    this.isCrouching = Boolean(crouching);
    if (this.isCrouching) this.isSprinting = false;
  }

  toggleCrouch() {
    this.setCrouch(!this.isCrouching);
    return this.isCrouching;
  }

  setHiding(hiding) {
    this.isHiding = Boolean(hiding);
    if (this.isHiding) {
      this.isSprinting = false;
      this.isCrouching = true;
    }
  }

  rechargeBattery(amount) {
    this.battery = Math.min(this.maxBattery, this.battery + amount);
  }

  update(inputMoveX, inputMoveY, wantsSprint, yaw, colliders, dt) {
    if (!this.isAlive) return;
    this._flickerClock += dt;

    const sinY = Math.sin(yaw);
    const cosY = Math.cos(yaw);
    this._forward.set(-sinY, 0, -cosY);
    this._right.set(cosY, 0, -sinY);

    this._moveDir.set(0, 0, 0);
    this._moveDir.addScaledVector(this._right, inputMoveX);
    this._moveDir.addScaledVector(this._forward, -inputMoveY);

    this.isMoving = !this.isHiding && this._moveDir.length() > 0.08;

    if (wantsSprint && this.isMoving && !this.isCrouching && !this.exhausted) {
      this.isSprinting = true;
      this.stamina -= 22 * dt;
      if (this.stamina <= 0) {
        this.stamina = 0;
        this.exhausted = true;
        this.isSprinting = false;
      }
    } else {
      this.isSprinting = false;
      const recovery = this.isMoving ? 10 : 19;
      this.stamina = Math.min(this.maxStamina, this.stamina + recovery * dt);
      if (this.exhausted && this.stamina >= 20) {
        this.exhausted = false;
      }
    }

    if (this.isMoving) {
      this._moveDir.normalize();
      const speed = this.isSprinting
        ? this.sprintSpeed
        : this.isCrouching
          ? this.crouchSpeed
          : this.walkSpeed;

      this.position.x += this._moveDir.x * speed * dt;
      this._resolveCollisions(colliders);
      this.position.z += this._moveDir.z * speed * dt;
      this._resolveCollisions(colliders);
    }

    const targetEye = this.isCrouching ? this.crouchingHeight : this.standingHeight;
    this.currentEyeHeight += (targetEye - this.currentEyeHeight) * Math.min(1, dt * 10);

    if (this.flashlightOn) {
      this.battery = Math.max(0, this.battery - 0.9 * dt);
      if (this.battery <= 0) {
        this.flashlightOn = false;
        this.flashlight.intensity = 0;
      } else if (this.battery < 18) {
        const flicker = Math.sin(this._flickerClock * 28) * Math.cos(this._flickerClock * 17);
        this.flashlight.intensity = flicker > 0.35 ? this.baseIntensity * 0.25 : this.baseIntensity * 0.85;
      } else {
        this.flashlight.intensity = this.baseIntensity;
      }
    } else {
      this.flashlight.intensity = 0;
    }
  }

  _resolveCollisions(colliders) {
    for (let i = 0; i < colliders.length; i++) {
      const box = colliders[i];
      const closestX = Math.max(box.min.x, Math.min(this.position.x, box.max.x));
      const closestZ = Math.max(box.min.z, Math.min(this.position.z, box.max.z));
      const dx = this.position.x - closestX;
      const dz = this.position.z - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < this.radius * this.radius) {
        const dist = Math.sqrt(distSq);
        if (dist > 0.0001) {
          const push = this.radius - dist;
          this.position.x += (dx / dist) * push;
          this.position.z += (dz / dist) * push;
        } else {
          const left = Math.abs(this.position.x - box.min.x);
          const right = Math.abs(box.max.x - this.position.x);
          const back = Math.abs(this.position.z - box.min.z);
          const front = Math.abs(box.max.z - this.position.z);
          const minPen = Math.min(left, right, back, front);
          if (minPen === left) this.position.x = box.min.x - this.radius;
          else if (minPen === right) this.position.x = box.max.x + this.radius;
          else if (minPen === back) this.position.z = box.min.z - this.radius;
          else this.position.z = box.max.z + this.radius;
        }
      }
    }
  }

  getStatusLabel() {
    if (!this.isAlive) return 'TERTANGKAP';
    if (this.isHiding) return 'SEMBUNYI';
    if (this.isSprinting) return 'LARI';
    if (this.isCrouching) return 'JONGKOK';
    return 'BERDIRI';
  }
}
