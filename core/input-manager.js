export class InputManager {
  constructor(element) {
    this.element=element;
    this.handlers={down:new Set(),move:new Set(),up:new Set()};
    this.abort=new AbortController();
    for(const [event,key] of [["pointerdown","down"],["pointermove","move"],["pointerup","up"],["pointercancel","up"]]) {
      element.addEventListener(event,e=>{
        const r=element.getBoundingClientRect();
        const style=window.getComputedStyle(element);
        const borderLeft=parseFloat(style.borderLeftWidth)||0;
        const borderTop=parseFloat(style.borderTopWidth)||0;
        const contentWidth=Math.max(1,r.width-borderLeft-(parseFloat(style.borderRightWidth)||0));
        const contentHeight=Math.max(1,r.height-borderTop-(parseFloat(style.borderBottomWidth)||0));
        const x=e.clientX-r.left-borderLeft;
        const y=e.clientY-r.top-borderTop;
        const p={x:Math.max(0,Math.min(element.width,x*element.width/contentWidth)),y:Math.max(0,Math.min(element.height,y*element.height/contentHeight)),pointerId:e.pointerId};
        this.handlers[key].forEach(fn=>fn(p,e));
      },{signal:this.abort.signal});
    }
  }
  on(type,fn) { this.handlers[type]?.add(fn); return ()=>this.handlers[type]?.delete(fn); }
  destroy() { this.abort.abort(); Object.values(this.handlers).forEach(s=>s.clear()); }
}