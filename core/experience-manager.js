export class ExperienceManager {
  constructor({ canvas, status, storage }) {
    Object.assign(this, { canvas, status, storage });
    this.active = null;
  }
  async load(factory, manifest) {
    await this.unload();
    this.active = await factory({ canvas:this.canvas, status:this.status, storage:this.storage, manifest });
    return this.active;
  }
  start() { this.active?.start?.(); }
  pause() { this.active?.pause?.(); }
  restart() { this.active?.restart?.(); }
  async unload() { if (this.active) { await this.active.destroy?.(); this.active = null; } }
}