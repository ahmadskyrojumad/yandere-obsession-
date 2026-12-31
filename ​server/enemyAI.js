// server/enemyAI.js
// Authoritative AI state machine for Yuna (runs exclusively on server)

const WAYPOINTS = [
  { x: 0, z: 16 },
  { x: 0, z: 8 },
  { x: 0, z: 0 },
  { x: 0, z: -8 },
  { x: 0, z: -15 },
  { x: -9, z: 8 },    // Ruang Kelas A
  { x: -9, z: -8 },   // Perpustakaan
  { x: 9, z: 8 },     // Ruang Guru
  { x: 9, z: -4 },    // Toilet
  { x: 9, z: -14 }    // Gudang
];

class YunaAI {
  constructor() {
    this.reset();
  }

  reset() {
    this.x = 0;
    this.y = 0;
    this.z = -15;
    this.yaw = 0;
    this.state = 'patrol'; // patrol | investigate | search | chase | return
    this.waypointIndex = 0;
    this.targetX = WAYPOINTS[0].x;
    this.targetZ = WAYPOINTS[0].z;
    this.targetPlayerId = null;
    this.stateTimer = 0;
    this.lastSeenTimer = 0;
    this.catchRadius = 1.15;
    this.detectRadius = 11.5;
    this.loseRadius = 17.5;
    this.walkSpeed = 1.85;
    this.chaseSpeed = 3.85;
    this.investigateSpeed = 2.6;
  }

  notifyNoise(x, z, intensity = 1) {
    if (this.state === 'chase') return;
    if (intensity >= 0.6) {
      this.state = 'investigate';
      this.targetX = x;
      this.targetZ = z;
      this.stateTimer = 6.0;
    }
  }

  update(playersMap, dt, onCatchPlayer) {
    const alivePlayers = [];
    for (const p of playersMap.values()) {
      if (p.alive) alivePlayers.push(p);
    }

    if (alivePlayers.length === 0) {
      this._patrol(dt);
      return this.getSnapshot();
    }

    // Find closest detectable player (hiding & crouching reduce detection)
    let closest = null;
    let closestDist = Infinity;

    for (const p of alivePlayers) {
      const dist = Math.hypot(p.x - this.x, p.z - this.z);
      let effectiveRange = this.detectRadius;
      if (p.hiding) effectiveRange = 1.8;
      else if (p.crouching) effectiveRange = 7.2;
      if (p.flashlightOn && !p.hiding) effectiveRange += 2.2;
      if (p.sprinting && !p.hiding) effectiveRange += 3.5;

      if (dist <= effectiveRange && dist < closestDist) {
        closestDist = dist;
        closest = p;
      }
    }

    // State transitions
    if (closest) {
      this.state = 'chase';
      this.targetPlayerId = closest.id;
      this.targetX = closest.x;
      this.targetZ = closest.z;
      this.lastSeenTimer = 3.5;
    } else if (this.state === 'chase') {
      this.lastSeenTimer -= dt;
      const target = playersMap.get(this.targetPlayerId);
      if (target && target.alive && !target.hiding) {
        const d = Math.hypot(target.x - this.x, target.z - this.z);
        if (d < this.loseRadius) {
          this.targetX = target.x;
          this.targetZ = target.z;
        }
      }
      if (this.lastSeenTimer <= 0) {
        this.state = 'search';
        this.stateTimer = 4.5;
        this.targetPlayerId = null;
      }
    }

    // Execute state movement
    switch (this.state) {
      case 'chase':
        this._moveToward(this.targetX, this.targetZ, this.chaseSpeed, dt);
        for (const p of alivePlayers) {
          const d = Math.hypot(p.x - this.x, p.z - this.z);
          if (d <= this.catchRadius && !p.hiding) {
            if (typeof onCatchPlayer === 'function') {
              onCatchPlayer(p.id);
            }
            this.state = 'return';
            this.stateTimer = 3.0;
            this.targetPlayerId = null;
            break;
          }
        }
        break;

      case 'investigate':
        if (this._moveToward(this.targetX, this.targetZ, this.investigateSpeed, dt) < 0.7) {
          this.state = 'search';
          this.stateTimer = 4.0;
        } else {
          this.stateTimer -= dt;
          if (this.stateTimer <= 0) {
            this.state = 'return';
          }
        }
        break;

      case 'search':
        this.yaw += Math.sin(Date.now() * 0.0025) * 1.4 * dt;
        this.stateTimer -= dt;
        if (this.stateTimer <= 0) {
          this.state = 'return';
        }
        break;

      case 'return': {
        const wp = WAYPOINTS[this.waypointIndex];
        if (this._moveToward(wp.x, wp.z, this.walkSpeed, dt) < 0.8) {
          this.state = 'patrol';
        }
        break;
      }

      case 'patrol':
      default:
        this._patrol(dt);
        break;
    }

    return this.getSnapshot();
  }

  _patrol(dt) {
    const wp = WAYPOINTS[this.waypointIndex];
    const dist = this._moveToward(wp.x, wp.z, this.walkSpeed, dt);
    if (dist < 0.8) {
      this.waypointIndex = (this.waypointIndex + 1) % WAYPOINTS.length;
    }
  }

  _moveToward(tx, tz, speed, dt) {
    const dx = tx - this.x;
    const dz = tz - this.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 0.05) {
      const step = Math.min(dist, speed * dt);
      this.x += (dx / dist) * step;
      this.z += (dz / dist) * step;
      this.yaw = Math.atan2(dx, dz);
    }
    // Keep within school bounds
    this.x = Math.max(-13.5, Math.min(13.5, this.x));
    this.z = Math.max(-17.5, Math.min(17.5, this.z));
    return dist;
  }

  getSnapshot() {
    return {
      x: Number(this.x.toFixed(2)),
      y: 0,
      z: Number(this.z.toFixed(2)),
      yaw: Number(this.yaw.toFixed(3)),
      state: this.state,
      targetPlayerId: this.targetPlayerId
    };
  }
}

module.exports = { YunaAI, WAYPOINTS };
