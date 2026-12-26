import { ExperienceManager } from "./experience-manager.js";
import { LocalStore } from "./storage.js";
import { registerOfflineSupport } from "./offline.js";
import { createGame01 } from "../experiences/game-01/experience.js?v=5";
const canvas=document.querySelector("#stage"), status=document.querySelector("#status");
const manager=new ExperienceManager({canvas,status,storage:new LocalStore()});
const start=document.querySelector("#start"), pause=document.querySelector("#pause"), reset=document.querySelector("#reset");
let loaded=false;
start.addEventListener("click",async()=>{
  try { if(!loaded){await manager.load(createGame01,{id:"game-01",version:"0.3.0"});loaded=true;}
    manager.start();start.disabled=true;pause.disabled=false;reset.disabled=false;status.textContent="Move the cursor-ball into the ball’s path. The whole wall breaks on impact; an existing gap is needed to travel through a tunnel.";
  } catch(e){status.textContent="Could not start: "+e.message;console.error(e);}
});
pause.addEventListener("click",()=>{manager.pause();start.disabled=false;start.textContent="Resume";pause.disabled=true;status.textContent="Paused.";});
reset.addEventListener("click",()=>{manager.restart();status.textContent="Restarted.";});
document.addEventListener("visibilitychange",()=>{if(document.hidden)manager.pause();});
window.addEventListener("pagehide",()=>manager.unload());
registerOfflineSupport();