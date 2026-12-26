export class Lifecycle {
  constructor() { this.running=false; this.destroyed=false; this.raf=0; this.listeners=[]; this.last=0; }
  listen(target,type,fn,options) {
    target.addEventListener(type,fn,options);
    this.listeners.push(()=>target.removeEventListener(type,fn,options));
  }
  start(frame) {
    if (this.running || this.destroyed) return;
    this.running=true; this.last=0;
    const tick=(now)=>{
      if(!this.running) return;
      const dt=this.last ? Math.min(40,now-this.last) : 16;
      this.last=now; frame(dt,now);
      if(this.running) this.raf=requestAnimationFrame(tick);
    };
    this.raf=requestAnimationFrame(tick);
  }
  pause() { this.running=false; cancelAnimationFrame(this.raf); }
  destroy() { this.pause(); this.listeners.splice(0).forEach(remove=>remove()); this.destroyed=true; }
}