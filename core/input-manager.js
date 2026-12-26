export class InputManager {
  constructor(element) {
    this.element=element; this.handlers={down:new Set(),move:new Set(),up:new Set()};
    this.abort=new AbortController();
    for(const [event,key] of [["pointerdown","down"],["pointermove","move"],["pointerup","up"],["pointercancel","up"]]) {
      element.addEventListener(event,e=>{
        const r=element.getBoundingClientRect();
        const p={x:(e.clientX-r.left)*element.width/r.width,y:(e.clientY-r.top)*element.height/r.height,pointerId:e.pointerId};
        this.handlers[key].forEach(fn=>fn(p,e));
      },{signal:this.abort.signal});
    }
  }
  on(type,fn) { this.handlers[type]?.add(fn); return ()=>this.handlers[type]?.delete(fn); }
  destroy() { this.abort.abort(); Object.values(this.handlers).forEach(s=>s.clear()); }
}