export class FirstPersonCamera {
  constructor(camera) {
    this.camera = camera;
    this.camera.rotation.order = 'YXZ';
    this.yaw = 0;
    this.pitch = 0;
    this.maxPitch = 1.28;
    this.sensitivity = 0.0046;
    this.bobTimer = 0;
    this.bobOffset = 0;
    this.shake = 0;
  }

  rotate(deltaX, deltaY) {
    this.yaw -= deltaX * this.sensitivity;
    this.pitch -= deltaY * this.sensitivity;
    this.pitch = Math.max(-this.maxPitch, Math.min(this.maxPitch, this.pitch));
  }

  setShake(amount) {
    this.shake = Math.max(this.shake, amount);
  }

  update(position, eyeHeight, isMoving, isSprinting, isCrouching, dt) {
    if (isMoving) {
      const freq = isSprinting ? 13.5 : isCrouching ? 6.0 : 9.0;
      const amp = isSprinting ? 0.065 : isCrouching ? 0.02 : 0.04;
      this.bobTimer += dt * freq;
      this.bobOffset = Math.sin(this.bobTimer) * amp;
    } else {
      this.bobTimer = 0;
      this.bobOffset += (0 - this.bobOffset) * Math.min(1, dt * 10);
    }

    let sx = 0;
    let sy = 0;
    if (this.shake > 0.001) {
      sx = (Math.random() - 0.5) * this.shake;
      sy = (Math.random() - 0.5) * this.shake;
      this.shake *= Math.pow(0.08, dt);
    } else {
      this.shake = 0;
    }

    this.camera.position.set(
      position.x + sx,
      position.y + eyeHeight + this.bobOffset + sy,
      position.z
    );
    this.camera.rotation.y = this.yaw;
    this.camera.rotation.x = this.pitch;
  }
}
