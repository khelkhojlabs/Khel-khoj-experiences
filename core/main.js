import { ExperienceManager } from "./experience-manager.js";
import { LocalStore } from "./storage.js";
import { registerOfflineSupport } from "./offline.js";
import { createGame01 } from "../experiences/game-01/experience.js?v=12";

const canvas=document.querySelector("#stage");
const status=document.querySelector("#status");
const manager=new ExperienceManager({canvas,status,storage:new LocalStore()});
const start=document.querySelector("#start");
const pause=document.querySelector("#pause");
const reset=document.querySelector("#reset");
const exit=document.querySelector("#exit-game");
let loaded=false;
let running=false;

const playIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" fill="currentColor" stroke="none"/></svg>';
const pauseIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14M16 5v14"/></svg>';

function setPauseButton(isPaused){
  pause.innerHTML=isPaused?playIcon:pauseIcon;
  pause.setAttribute("aria-label",isPaused?"Resume":"Pause");
  pause.title=isPaused?"Resume":"Pause";
}
function refreshLayout(){requestAnimationFrame(()=>manager.active?.resize?.());}

canvas.addEventListener("experiencerestart",()=>{
  document.body.classList.remove("game-over");
  status.textContent="Move the square. Deflect the ball. Collect points.";
});
start.addEventListener("click",async()=>{
  document.body.classList.add("is-playing");
  // Request fullscreen synchronously from the Start gesture, before awaiting module loading.
  let fullscreenAttempt=Promise.resolve(false);
  if(window.matchMedia?.("(max-width: 760px), (pointer: coarse)").matches&&!document.fullscreenElement&&document.documentElement.requestFullscreen){
    try{fullscreenAttempt=document.documentElement.requestFullscreen().then(()=>true).catch(()=>false);}catch(e){/* 90%-viewport play mode remains available. */}
  }
  if(!loaded){
    try{await manager.load(createGame01,{id:"game-01",version:"0.8.1"});loaded=true;}
    catch(e){
      document.body.classList.remove("is-playing");
      if(document.fullscreenElement){try{await document.exitFullscreen();}catch(exitError){}}
      status.textContent="Could not start: "+e.message;console.error(e);return;
    }
  }
  await fullscreenAttempt;
  manager.active?.resize?.();
  manager.start();
  running=true;start.disabled=true;pause.disabled=false;reset.disabled=false;
  setPauseButton(false);
  status.textContent="Move the square. Deflect the ball. Collect points.";
  refreshLayout();
});
pause.addEventListener("click",()=>{
  if(!running)return;
  if(pause.getAttribute("aria-label")==="Resume"){manager.start();setPauseButton(false);status.textContent="Resumed.";}
  else{manager.pause();setPauseButton(true);status.textContent="Paused.";}
});
reset.addEventListener("click",()=>{
  if(!loaded)return;
  document.body.classList.remove("game-over");
  manager.restart();
  manager.start();
  running=true;
  pause.disabled=false;
  setPauseButton(false);
  status.textContent="Restarted.";
});
exit.addEventListener("click",async()=>{
  if(running)manager.pause();
  running=false;
  document.body.classList.remove("is-playing","game-over");
  if(document.fullscreenElement){try{await document.exitFullscreen();}catch(e){/* Navigation still exits the game. */}}
  window.top.location.assign("https://khelkhojlabs.in/make/");
});
document.addEventListener("fullscreenchange",refreshLayout);
document.addEventListener("visibilitychange",()=>{if(document.hidden&&running){manager.pause();setPauseButton(true);}});
window.addEventListener("pagehide",()=>manager.unload());
registerOfflineSupport();