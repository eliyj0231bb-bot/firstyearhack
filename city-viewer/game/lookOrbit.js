const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
export const LOOK_IDLE = 1.25;

// Mouse offsets belong to the camera and ease back toward the subject's heading.
export class LookOrbit {
  constructor() { this.reset(); }

  reset() {
    this.yaw = 0;
    this.pitch = 0;
    this.idle = LOOK_IDLE;
  }

  drag(dx, dy) {
    this.rotate(-dx * 0.006, dy * 0.004);
  }

  rotate(yaw, pitch) {
    if (!yaw && !pitch) return;
    this.yaw = clamp(this.yaw + yaw, -2.55, 2.55);
    this.pitch = clamp(this.pitch + pitch, -0.28, 0.56);
    this.idle = 0;
  }

  followTurn(yawDelta) {
    this.yaw = clamp(this.yaw - yawDelta, -2.55, 2.55);
  }

  update(dt) {
    this.idle += dt;
    if (this.idle >= LOOK_IDLE) {
      const decay = Math.exp(-dt * 4.2);
      this.yaw *= decay;
      this.pitch *= decay;
    }
  }
}
