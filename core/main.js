import { ExperienceManager } from "./experience-manager.js";
import { LocalStore } from "./storage.js";
import { registerOfflineSupport } from "./offline.js";
import { createGame01 } from "../experiences/game-01/experience.js?v=17";

const params=new URLSearchParams(window.location.search);
const mode=["play","write","draw"].includes(params.get("mode"))?params.get("mode"):"play";
const autostart=mode==="play"&&params.get("autostart")==="1";
const workspace=document.querySelector("#workspace");
const title=document.querySelector("#workspace-title");
const fullscreen=document.querySelector("#fullscreen-toggle");
const edgeExpand=document.querySelector("#edge-expand");
const exit=document.querySelector("#exit-workspace");
const back=document.querySelector(".back-link");
const labels={play:"Ball n Wall",write:"Write",draw:"Draw"};
document.body.dataset.mode=mode;
title.textContent=labels[mode];
document.title=labels[mode]+" — Khel खोज";
document.querySelectorAll(".mode-panel").forEach(panel=>{panel.hidden=panel.id!=="mode-"+mode;});
exit.textContent=mode==="play"?"Exit game":"Exit "+mode.charAt(0).toUpperCase()+mode.slice(1);
back.href="https://khelkhojlabs.in/make/";
back.setAttribute("aria-label","Back to Make");
back.addEventListener("click",event=>{event.preventDefault();window.top.location.replace("https://khelkhojlabs.in/make/");});

const expandIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 3H3v5M16 3h5v5M3 16v5h5M21 16v5h-5"/></svg>';
const contractIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3v6H3M15 3v6h6M3 15h6v6M21 15h-6v6"/></svg>';
const fullIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 3H3v5M16 3h5v5M3 16v5h5M21 16v5h-5"/></svg>';
const exitFullIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3v6H3M15 3v6h6M3 15h6v6M21 15h-6v6"/></svg>';

function updateViewControls(){
  let hostedFull=false;
  try{hostedFull=window.parent!==window&&window.parent.document.fullscreenElement===window.frameElement;}catch(error){}
  const full=Boolean(document.fullscreenElement)||hostedFull;
  fullscreen.innerHTML=full?exitFullIcon:fullIcon;
  fullscreen.setAttribute("aria-label",full?"Exit fullscreen":"Enter fullscreen");
  fullscreen.title=full?"Exit fullscreen":"Fullscreen";
  const expanded=workspace.classList.contains("expanded");
  edgeExpand.innerHTML=expanded?contractIcon:expandIcon;
  edgeExpand.setAttribute("aria-label",expanded?"Contract workspace":"Expand workspace");
  edgeExpand.title=expanded?"Contract":"Expand";
  requestAnimationFrame(()=>manager?.active?.resize?.());
}

edgeExpand.addEventListener("click",()=>{
  workspace.classList.toggle("expanded");
  updateViewControls();
});
fullscreen.addEventListener("click",async()=>{
  try{
    let hostedFull=false;
    try{hostedFull=window.parent!==window&&window.parent.document.fullscreenElement===window.frameElement;}catch(error){}
    if(hostedFull) await window.parent.document.exitFullscreen();
    else if(window.parent!==window&&window.frameElement?.requestFullscreen) await window.frameElement.requestFullscreen();
    else if(document.fullscreenElement) await document.exitFullscreen();
    else if(workspace.requestFullscreen) await workspace.requestFullscreen();
  }catch(error){
    workspace.classList.add("expanded");
    updateViewControls();
  }
});
function syncHostedFullscreen(){
  let hostedFull=false;
  try{hostedFull=window.parent!==window&&window.parent.document.fullscreenElement===window.frameElement;}catch(error){}
  if(window.parent!==window&&workspace.classList.contains("hosted-fullscreen")&&!hostedFull){
    workspace.classList.remove("expanded");
  }
  updateViewControls();
}
document.addEventListener("fullscreenchange",syncHostedFullscreen);
try{if(window.parent!==window)window.parent.document.addEventListener("fullscreenchange",syncHostedFullscreen);}catch(error){}

exit.addEventListener("click",()=>{
  if(mode==="play"&&manager)manager.pause();
  window.top.location.replace("https://khelkhojlabs.in/make/");
});

// The Make page and each interaction page use ordinary navigation. We do not
// intercept horizontal touch gestures, leaving browser/OS swipe-back behaviour intact.

let manager=null;
if(mode==="play"){
  const canvas=document.querySelector("#stage");
  const status=document.querySelector("#status");
  manager=new ExperienceManager({canvas,status,storage:new LocalStore()});
  const start=document.querySelector("#start");
  const pause=document.querySelector("#pause");
  const reset=document.querySelector("#reset");
  let loaded=false,running=false,paused=false;
  const playIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" fill="currentColor" stroke="none"/></svg>';
  const pauseIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14M16 5v14"/></svg>';
  function setPauseButton(value){
    paused=value;
    pause.innerHTML=value?playIcon:pauseIcon;
    pause.setAttribute("aria-label",value?"Resume":"Pause");
    pause.title=value?"Resume":"Pause";
  }
  canvas.addEventListener("experiencerestart",()=>{
    status.textContent="A new round. Keep the ball away from the wall eater.";
  });
  async function beginGame({requestFull=false,hideStart=false}={}){
    if(requestFull&&!document.fullscreenElement&&workspace.requestFullscreen){
      try{await workspace.requestFullscreen();}catch(error){}
    }
    start.disabled=true;
    if(hideStart)start.hidden=true;
    if(!loaded){
      try{await manager.load(createGame01,{id:"game-01",version:"0.9.0"});loaded=true;}
      catch(error){start.disabled=false;start.hidden=false;status.textContent="Could not start: "+error.message;console.error(error);return;}
    }
    manager.active?.resize?.();
    manager.start();running=true;pause.disabled=false;reset.disabled=false;
    setPauseButton(false);
    status.textContent="Keep the ball moving. Watch for openings.";
  }
  start.addEventListener("click",()=>beginGame({requestFull:true}));
  if(autostart){
    workspace.classList.add("hosted-fullscreen","expanded");
    beginGame({hideStart:true});
  }
  pause.addEventListener("click",()=>{
    if(!running)return;
    if(paused){manager.start();setPauseButton(false);status.textContent="Resumed.";}
    else{manager.pause();setPauseButton(true);status.textContent="Paused.";}
  });
  reset.addEventListener("click",()=>{
    if(!loaded)return;
    manager.restart();manager.start();running=true;
    pause.disabled=false;reset.disabled=false;start.disabled=true;
    setPauseButton(false);status.textContent="Restarted.";
  });
  document.addEventListener("fullscreenchange",()=>manager.active?.resize?.());
  window.addEventListener("resize",()=>manager.active?.resize?.());
  if(window.visualViewport)window.visualViewport.addEventListener("resize",()=>manager.active?.resize?.());
  document.addEventListener("visibilitychange",()=>{if(document.hidden&&running){manager.pause();setPauseButton(true);}});
  window.addEventListener("pagehide",()=>manager.unload());
}

if(mode==="write"){
  const area=document.querySelector("#write-area");
  const status=document.querySelector("#write-status");
  const key="khel-khoj-write-note-v1";
  try{area.value=localStorage.getItem(key)||"";}catch(error){}
  function save(){
    try{localStorage.setItem(key,area.value);status.textContent="Saved only on this device.";}
    catch(error){status.textContent="Could not save in this browser. You can still share or copy your writing.";}
  }
  let saveTimer=0;
  area.addEventListener("input",()=>{
    status.textContent="Saving on this device…";
    clearTimeout(saveTimer);saveTimer=setTimeout(save,350);
  });
  document.querySelector("#save-note").addEventListener("click",save);
  document.querySelector("#clear-note").addEventListener("click",()=>{
    area.value="";save();area.focus();
  });
  document.querySelector("#share-note").addEventListener("click",async()=>{
    const text=area.value.trim();
    if(!text){status.textContent="Write something before sharing.";return;}
    try{
      if(navigator.share)await navigator.share({title:"A note from Khel खोज",text});
      else if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(text);status.textContent="Copied. You can now paste and share your note.";}
      else{status.textContent="Sharing is unavailable in this browser. Your note remains private here.";}
    }catch(error){if(error.name!=="AbortError")status.textContent="Could not open sharing. Your note is still private.";}
  });
}

if(mode==="draw"){
  const canvas=document.querySelector("#draw-canvas");
  const ctx=canvas.getContext("2d");
  const status=document.querySelector("#draw-status");
  const prompt=document.querySelector("#draw-prompt");
  const restingPencil=document.querySelector("#pencil-resting");
  const pencil=document.querySelector("#pencil-tool");
  const eraser=document.querySelector("#eraser-tool");
  const colour=document.querySelector("#draw-colour");
  const thickness=document.querySelector("#draw-thickness");
  const thicknessValue=document.querySelector("#thickness-value");
  const key="khel-khoj-drawing-v1";
  let activeTool="pencil",drawing=false,last=null,saveAfterStroke=false;
  function setTool(tool){
    activeTool=tool;
    pencil.classList.toggle("selected",tool==="pencil");
    eraser.classList.toggle("selected",tool==="eraser");
    pencil.setAttribute("aria-pressed",String(tool==="pencil"));
    eraser.setAttribute("aria-pressed",String(tool==="eraser"));
    canvas.classList.toggle("eraser-cursor",tool==="eraser");
    canvas.classList.toggle("pencil-cursor",tool==="pencil");
  }
  pencil.addEventListener("click",()=>setTool("pencil"));
  setTool("pencil");
  eraser.addEventListener("click",()=>setTool("eraser"));
  thickness.addEventListener("input",()=>{thicknessValue.value=thickness.value;});
  function saveDrawing(){
    try{localStorage.setItem(key,canvas.toDataURL("image/png"));status.textContent="Saved only on this device.";}
    catch(error){status.textContent="Drawing remains in this page, but could not be saved locally.";}
  }
  function fitCanvas(){
    const rect=canvas.getBoundingClientRect();
    if(!rect.width||!rect.height)return;
    const ratio=Math.min(window.devicePixelRatio||1,2);
    const width=Math.round(rect.width*ratio),height=Math.round(rect.height*ratio);
    if(canvas.width===width&&canvas.height===height)return;
    const previous=document.createElement("canvas");
    previous.width=canvas.width;previous.height=canvas.height;
    previous.getContext("2d").drawImage(canvas,0,0);
    canvas.width=width;canvas.height=height;
    ctx.clearRect(0,0,width,height);
    if(previous.width&&previous.height)ctx.drawImage(previous,0,0,width,height);
  }
  function loadDrawing(){
    try{
      const saved=localStorage.getItem(key);
      if(!saved)return;
      prompt?.classList.add("gone");
      restingPencil?.classList.add("gone");
      const image=new Image();
      image.onload=()=>{ctx.drawImage(image,0,0,canvas.width,canvas.height);};
      image.src=saved;
    }catch(error){}
  }
  fitCanvas();loadDrawing();
  const observer=new ResizeObserver(()=>fitCanvas());
  observer.observe(canvas);
  function point(event){
    const rect=canvas.getBoundingClientRect();
    return {x:(event.clientX-rect.left)*canvas.width/rect.width,y:(event.clientY-rect.top)*canvas.height/rect.height};
  }
  canvas.addEventListener("pointerdown",event=>{
    event.preventDefault();prompt?.classList.add("gone");restingPencil?.classList.add("gone");drawing=true;canvas.setPointerCapture(event.pointerId);
    last=point(event);
    ctx.beginPath();ctx.moveTo(last.x,last.y);
    ctx.globalCompositeOperation=activeTool==="eraser"?"destination-out":"source-over";
    ctx.strokeStyle=colour.value;
    ctx.lineWidth=Number(thickness.value)*(canvas.width/canvas.getBoundingClientRect().width)*(activeTool==="eraser"?3:1);
    ctx.lineCap="round";ctx.lineJoin="round";ctx.globalAlpha=activeTool==="eraser"?1:.82;
    ctx.lineTo(last.x+.01,last.y+.01);ctx.stroke();
  });
  canvas.addEventListener("pointermove",event=>{
    if(!drawing)return;event.preventDefault();
    const next=point(event);
    ctx.beginPath();ctx.moveTo(last.x,last.y);ctx.lineTo(next.x,next.y);ctx.stroke();
    last=next;
  });
  function finish(event){
    if(!drawing)return;
    event.preventDefault();drawing=false;last=null;
    ctx.globalCompositeOperation="source-over";ctx.globalAlpha=1;
    saveDrawing();
  }
  canvas.addEventListener("pointerup",finish);
  canvas.addEventListener("pointercancel",finish);
  document.querySelector("#clear-drawing").addEventListener("click",()=>{
    ctx.globalCompositeOperation="source-over";ctx.globalAlpha=1;
    ctx.clearRect(0,0,canvas.width,canvas.height);
    saveDrawing();prompt?.classList.remove("gone");restingPencil?.classList.remove("gone");status.textContent="Sheet cleared.";
  });
  function makePaperExport(){
    const output=document.createElement("canvas");
    output.width=canvas.width;output.height=canvas.height;
    const outputContext=output.getContext("2d");
    outputContext.fillStyle="#e9e0cf";
    outputContext.fillRect(0,0,output.width,output.height);
    outputContext.drawImage(canvas,0,0);
    return output;
  }
  document.querySelector("#download-drawing").addEventListener("click",()=>{
    const output=makePaperExport();
    const link=document.createElement("a");link.download="khel-khoj-drawing.png";link.href=output.toDataURL("image/png");link.click();
  });
  document.querySelector("#share-drawing").addEventListener("click",async()=>{
    try{
      const output=makePaperExport();
      const blob=await new Promise(resolve=>output.toBlob(resolve,"image/png"));
      if(!blob){status.textContent="Could not prepare the drawing for sharing.";return;}
      const file=new File([blob],"khel-khoj-drawing.png",{type:"image/png"});
      if(navigator.canShare?.({files:[file]})&&navigator.share)await navigator.share({files:[file],title:"A drawing from Khel खोज"});
      else{document.querySelector("#download-drawing").click();status.textContent="Downloaded. You can attach the drawing wherever you choose to share it.";}
    }catch(error){if(error.name!=="AbortError")status.textContent="Could not open sharing. Your drawing remains private here.";}
  });
}
updateViewControls();
registerOfflineSupport();
