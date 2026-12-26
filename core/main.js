import { ExperienceManager } from "./experience-manager.js";
import { LocalStore } from "./storage.js";
import { registerOfflineSupport } from "./offline.js";
import { createGame01 } from "../experiences/game-01/experience.js?v=10";

const canvas=document.querySelector("#stage");
const status=document.querySelector("#status");
const manager=new ExperienceManager({canvas,status,storage:new LocalStore()});
const start=document.querySelector("#start");
const pause=document.querySelector("#pause");
const reset=document.querySelector("#reset");
const fullscreen=document.querySelector("#fullscreen-toggle");
let loaded=false;

function updateFullscreenLabel(){
  fullscreen.textContent=document.fullscreenElement?"Exit full screen":"Full screen";
}
canvas.addEventListener("experiencegameover",()=>{
  document.body.classList.add("game-over");
});
canvas.addEventListener("experiencerestart",()=>{
  document.body.classList.remove("game-over");
  status.textContent="Move the square. Deflect the ball. Collect points.";
});
start.addEventListener("click",async()=>{
  document.body.classList.add("is-playing");
  try{
    if(!loaded){
      await manager.load(createGame01,{id:"game-01",version:"0.8.0"});
      loaded=true;
    }
    manager.active?.resize?.();
    manager.start();
    start.disabled=true;
    pause.disabled=false;
    reset.disabled=false;
    status.textContent="Move the square. Deflect the ball. Collect points.";
  }catch(e){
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
    }else if(document.documentElement.requestFullscreen){
      await document.documentElement.requestFullscreen();
    }else{
      status.textContent="Fullscreen is unavailable in this browser.";
    }
  }catch(e){
    status.textContent="Fullscreen was blocked. Use the browser's full-screen option.";
  }
});
document.addEventListener("fullscreenchange",()=>{
  updateFullscreenLabel();
  manager.active?.resize?.();
});
reset.addEventListener("click",()=>{
  document.body.classList.remove("game-over");
  pause.textContent="Pause";
  manager.restart();
  status.textContent="Restarted.";
});
document.addEventListener("visibilitychange",()=>{if(document.hidden)manager.pause();});
window.addEventListener("pagehide",()=>manager.unload());
registerOfflineSupport();
