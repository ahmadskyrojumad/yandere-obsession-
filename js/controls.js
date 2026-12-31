export class InputController {
  constructor(callbacks = {}) {
    this.callbacks = callbacks;
    this.moveX = 0;
    this.moveY = 0;
    this.sprintToggle = false;

    this._joystickTouchId = null;
    this._lookTouchId = null;
    this._joystickCenter = { x: 0, y: 0 };
    this._joystickMaxRadius = 42;
    this._lastLook = { x: 0, y: 0 };
    this._keys = new Set();

    this.joystickZone = document.getElementById('joystick-zone');
    this.joystickBase = document.getElementById('joystick-base');
    this.joystickKnob = document.getElementById('joystick-knob');
    this.lookZone = document.getElementById('look-zone');

    this.btnSprint = document.getElementById('btn-sprint');
    this.btnCrouch = document.getElementById('btn-crouch');
    this.btnFlashlight = document.getElementById('btn-flashlight');
    this.btnInteract = document.getElementById('btn-interact');
    this.btnHide = document.getElementById('btn-hide');

    this._bindTouch();
    this._bindButtons();
    this._bindKeyboard();
  }

  _bindTouch() {
    this.joystickZone.addEventListener('touchstart', (e) => {
      if (this._joystickTouchId !== null) return;
      const touch = e.changedTouches[0];
      this._joystickTouchId = touch.identifier;
      const rect = this.joystickBase.getBoundingClientRect();
      this._joystickCenter.x = rect.left + rect.width / 2;
      this._joystickCenter.y = rect.top + rect.height / 2;
      this._updateJoystick(touch.clientX, touch.clientY);
    }, { passive: true });

    this.joystickZone.addEventListener('touchmove', (e) => {
      for (const touch of e.changedTouches) {
        if (touch.identifier === this._joystickTouchId) {
          this._updateJoystick(touch.clientX, touch.clientY);
          break;
        }
      }
    }, { passive: true });

    const endJoystick = (e) => {
      for (const touch of e.changedTouches) {
        if (touch.identifier === this._joystickTouchId) {
          this._joystickTouchId = null;
          this.moveX = 0;
          this.moveY = 0;
          this.joystickKnob.style.transform = 'translate(0px, 0px)';
          break;
        }
      }
    };
    this.joystickZone.addEventListener('touchend', endJoystick, { passive: true });
    this.joystickZone.addEventListener('touchcancel', endJoystick, { passive: true });

    this.lookZone.addEventListener('touchstart', (e) => {
      if (this._lookTouchId !== null) return;
      const touch = e.changedTouches[0];
      this._lookTouchId = touch.identifier;
      this._lastLook.x = touch.clientX;
      this._lastLook.y = touch.clientY;
    }, { passive: true });

    this.lookZone.addEventListener('touchmove', (e) => {
      for (const touch of e.changedTouches) {
        if (touch.identifier === this._lookTouchId) {
          const dx = touch.clientX - this._lastLook.x;
          const dy = touch.clientY - this._lastLook.y;
          this._lastLook.x = touch.clientX;
          this._lastLook.y = touch.clientY;
          if (this.callbacks.onLook) this.callbacks.onLook(dx, dy);
          break;
        }
      }
    }, { passive: true });

    const endLook = (e) => {
      for (const touch of e.changedTouches) {
        if (touch.identifier === this._lookTouchId) {
          this._lookTouchId = null;
          break;
        }
      }
    };
    this.lookZone.addEventListener('touchend', endLook, { passive: true });
    this.lookZone.addEventListener('touchcancel', endLook, { passive: true });
  }

  _updateJoystick(clientX, clientY) {
    let dx = clientX - this._joystickCenter.x;
    let dy = clientY - this._joystickCenter.y;
    const dist = Math.hypot(dx, dy);
    if (dist > this._joystickMaxRadius) {
      dx = (dx / dist) * this._joystickMaxRadius;
      dy = (dy / dist) * this._joystickMaxRadius;
    }
    this.moveX = dx / this._joystickMaxRadius;
    this.moveY = dy / this._joystickMaxRadius;
    this.joystickKnob.style.transform = `translate(${dx}px, ${dy}px)`;
  }

  _bindButtons() {
    const bindTap = (btn, handler) => {
      btn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        handler();
      });
    };
    bindTap(this.btnSprint, () => {
      this.sprintToggle = !this.sprintToggle;
      if (this.callbacks.onSprintToggle) this.callbacks.onSprintToggle(this.sprintToggle);
    });
    bindTap(this.btnCrouch, () => this.callbacks.onCrouch?.());
    bindTap(this.btnFlashlight, () => this.callbacks.onFlashlight?.());
    bindTap(this.btnInteract, () => this.callbacks.onInteract?.());
    bindTap(this.btnHide, () => this.callbacks.onHide?.());
  }

  _bindKeyboard() {
    window.addEventListener('keydown', (e) => {
      this._keys.add(e.code);
      if (e.repeat) return;
      if (e.code === 'KeyF') this.callbacks.onFlashlight?.();
      if (e.code === 'KeyC') this.callbacks.onCrouch?.();
      if (e.code === 'KeyE') this.callbacks.onInteract?.();
      if (e.code === 'KeyH') this.callbacks.onHide?.();
    });
    window.addEventListener('keyup', (e) => this._keys.delete(e.code));
  }

  getMovement() {
    if (this._joystickTouchId !== null) return { x: this.moveX, y: this.moveY };
    let kx = 0;
    let ky = 0;
    if (this._keys.has('KeyA') || this._keys.has('ArrowLeft')) kx -= 1;
    if (this._keys.has('KeyD') || this._keys.has('ArrowRight')) kx += 1;
    if (this._keys.has('KeyW') || this._keys.has('ArrowUp')) ky -= 1;
    if (this._keys.has('KeyS') || this._keys.has('ArrowDown')) ky += 1;
    return { x: kx, y: ky };
  }

  wantsSprint() {
    return this.sprintToggle || this._keys.has('ShiftLeft') || this._keys.has('ShiftRight');
  }

  setSprintState(active) {
    this.sprintToggle = Boolean(active);
  }
}
