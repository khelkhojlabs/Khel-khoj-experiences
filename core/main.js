import { ExperienceManager } from "./experience-manager.js";
import { LocalStore } from "./storage.js";
import { registerOfflineSupport } from "./offline.js";
import { createGame01 } from "../experiences/game-01/experience.js?v=8";
const canvas=document.querySelector("#stage"), status=document.querySelector("#status");
const manager=new ExperienceManager({canvas,status,storage:new LocalStore()});
const start=document.querySelector("#start"), pause=document.querySelector("#pause"), reset=document.querySelector("#reset");
let loaded=false;
canvas.addEventListener("experiencegameover",()=>document.body.classList.add("game-over"));
start.addEventListener("click",async()=>{
  document.body.classList.add("is-playing");
  try { if(!loaded){await manager.load(createGame01,{id:"game-01",version:"0.6.0"});loaded=true;}
    manager.start();start.disabled=true;pause.disabled=false;reset.disabled=false;status.textContent="Move the square deflector into the ball’s path. Only the wall section hit breaks. Every third successful deflection releases a moving point; collect it with the play ball.";
  } catch(e){document.body.classList.remove("is-playing");status.textContent="Could not start: "+e.message;console.error(e);}
});
pause.addEventListener("click",()=>{if(pause.textContent==="Resume"){manager.start();pause.textContent="Pause";status.textContent="Resumed.";}else{manager.pause();pause.textContent="Resume";status.textContent="Paused.";}});
reset.addEventListener("click",()=>{document.body.classList.remove("game-over");manager.restart();status.textContent="Restarted.";});
document.addEventListener("visibilitychange",()=>{if(document.hidden)manager.pause();});
window.addEventListener("pagehide",()=>manager.unload());
registerOfflineSupport();