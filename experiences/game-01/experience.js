import { Lifecycle } from "../../core/lifecycle.js";
import { InputManager } from "../../core/input-manager.js";

/* Framework smoke-test stub only. The agreed three-life/tunnel game is not implemented yet. */
export function createGame01({canvas,status,storage}) {
  const ctx=canvas.getContext("2d");
  if(!ctx) throw new Error("Canvas unavailable");
  const life=new Lifecycle(), input=new InputManager(canvas);
  const w=canvas.width,h=canvas.height;
  let ball={x:w*.2,y:h*.72,vx:2.2,vy:-1.1}, drag=null;
  function draw() {
    ctx.clearRect(0,0,w,h); ctx.fillStyle="#25231d"; ctx.fillRect(0,0,w,h);
    ctx.strokeStyle="#a99d83"; ctx.lineWidth=5; ctx.strokeRect(36,36,w-72,h-72);
    ctx.fillStyle="#70483d"; ctx.beginPath(); ctx.arc(w/2,h/2,48,0,Math.PI*2); ctx.fill();
    ctx.fillStyle="#ead7c2"; ctx.font="bold 12px sans-serif"; ctx.textAlign="center"; ctx.fillText("EATER",w/2,h/2+4);
    ctx.fillStyle="#d8bd83"; ctx.beginPath(); ctx.arc(ball.x,ball.y,12,0,Math.PI*2); ctx.fill();
    if(drag){ctx.strokeStyle="#e4c98d";ctx.setLineDash([7,6]);ctx.beginPath();ctx.moveTo(ball.x,ball.y);ctx.lineTo(ball.x+(ball.x-drag.x)*1.4,ball.y+(ball.y-drag.y)*1.4);ctx.stroke();ctx.setLineDash([]);}
  }
  function reset(){ball={x:w*.2,y:h*.72,vx:2.2,vy:-1.1};draw();}
  function update(dt) {
    if(drag) return;
    const f=dt/16; ball.vy+=.018*f; ball.x+=ball.vx*f; ball.y+=ball.vy*f;
    if(ball.x<48||ball.x>w-48) ball.vx*=-.88;
    if(ball.y<48||ball.y>h-48) ball.vy*=-.88;
    ball.x=Math.max(48,Math.min(w-48,ball.x)); ball.y=Math.max(48,Math.min(h-48,ball.y));
    if(Math.hypot(ball.x-w/2,ball.y-h/2)<60){reset();status.textContent="Caught by the eater — prototype reset.";}
  }
  input.on("down",p=>{if(Math.hypot(p.x-ball.x,p.y-ball.y)<44){drag=p;canvas.setPointerCapture?.(p.pointerId);}});
  input.on("move",p=>{if(drag)drag=p;});
  input.on("up",p=>{if(!drag)return;ball.vx=Math.max(-11,Math.min(11,(ball.x-p.x)*.075));ball.vy=Math.max(-11,Math.min(11,(ball.y-p.y)*.075));drag=null;});
  return {
    start(){life.start(dt=>{update(dt);draw();});},
    pause(){life.pause();},
    restart:reset,
    async destroy(){life.destroy();input.destroy();},
    saveProgress(data){return storage.set("game-01",data);},
    loadProgress(){return storage.get("game-01");}
  };
}