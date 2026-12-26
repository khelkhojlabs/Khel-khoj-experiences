import { ExperienceManager } from "./experience-manager.js";
import { LocalStore } from "./storage.js";
import { registerOfflineSupport } from "./offline.js";
import { createGame01 } from "../experiences/game-01/experience.js?v=9";
const canvas=document.querySelector("#stage"), status=document.querySelector("#status");
const card=document.querySelector(".experience-card");
const manager=new ExperienceManager({canvas,status,storage:new LocalStore()});
const start=document.querySelector("#start"), pause=document.querySelector("#pause");
const reset=document.querySelector("#reset"), fullscreen=document.querySelector("#fullscreen-toggle");
const overlay=document.querySelector("#game-over-overlay");
let loaded=false;

function updateFullscreenLabel(){
  fullscreen.textContent=document.fullscreenElement?"Exit full screen":"Full screen";
}
canvas.addEventListener("experiencegameover",()=>{
  document.body.classList.add("game-over");
  overlay.setAttribute("aria-hidden","false");
  reset.focus();
});
start.addEventListener("click",async()=>{
  document.body.classList.add("is-playing");
  // Request native fullscreen directly inside the Start gesture on mobile.
  // The CSS full-window layout remains as a fallback where the API is unavailable.
  if(window.matchMedia?.("(max-width: 760px), (pointer: coarse)").matches &&
     !document.fullscreenElement && card.requestFullscreen){
    try{
      card.requestFullscreen().catch(()=>{
        status.textContent="Using full-window mode. Tap Full screen if supported.";
      });
    }catch(e){
      status.textContent="Using full-window mode. Tap Full screen if supported.";
    }
  }
  try {
    if(!loaded){await manager.load(createGame01,{id:"game-01",version:"0.7.0"});loaded=true;}
    manager.active?.resize?.();
    manager.start();
    start.disabled=true;
    pause.disabled=false;
    status.textContent="Move the square. Deflect the ball. Collect points.";
  } catch(e){
    document.body.classList.remove("is-playing");
    status.textContent="Could not start: "+e.message;
    console.error(e);
  }
});
pause.addEventListener("click",()=>{
  if(pause.textContent==="Resume"){
    manager.start();pause.textContent="Pause";status.textContent="Resumed.";
  }else{
    manager.pause();pause.textContent="Resume";status.textContent="Paused.";
  }
});
fullscreen.addEventListener("click",async()=>{
  try{
    if(document.fullscreenElement){
      await document.exitFullscreen();
    }else if(card.requestFullscreen){
      await card.requestFullscreen();
    }else{
      status.textContent="Native fullscreen is unavailable; the game is using the full window.";
    }
  }catch(e){
    status.textContent="Fullscreen could not be started in this browser.";
  }
});
document.addEventListener("fullscreenchange",()=>{
  updateFullscreenLabel();
  manager.active?.resize?.();
});
reset.addEventListener("click",()=>{
  document.body.classList.remove("game-over");
  overlay.setAttribute("aria-hidden","true");
  pause.textContent="Pause";
  manager.restart();
  status.textContent="Restarted.";
});
document.addEventListener("visibilitychange",()=>{if(document.hidden)manager.pause();});
window.addEventListener("pagehide",()=>manager.unload());
registerOfflineSupport();
