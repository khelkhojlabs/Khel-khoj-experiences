import { ExperienceManager } from "./experience-manager.js";
import { LocalStore } from "./storage.js";
import { registerOfflineSupport } from "./offline.js";
import { createGame01 } from "../experiences/game-01/experience.js?v=25";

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
exit.textContent="Exit "+mode.charAt(0).toUpperCase()+mode.slice(1);
exit.hidden=mode==="play";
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
    if(hostedFull){
      const hostFrame=window.parent.document.fullscreenElement;
      if(hostFrame)hostFrame.dataset.kklRequestedFullscreenExit="1";
      await window.parent.document.exitFullscreen();
    }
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
  const overlay=document.querySelector("#game-overlay");
  const overlayKicker=document.querySelector("#game-overlay-kicker");
  const overlayTitle=document.querySelector("#game-overlay-title");
  const overlayCopy=document.querySelector("#game-overlay-copy");
  const overlayRules=document.querySelector("#game-overlay-rules");
  const overlaySummary=document.querySelector("#game-overlay-summary");
  const summaryPoints=document.querySelector("#summary-points");
  const summaryLives=document.querySelector("#summary-lives");
  const summaryTime=document.querySelector("#summary-time");
  const startGame=document.querySelector("#start-game");
  const controls=document.querySelector("#game-controls");
  const pauseToggle=document.querySelector("#pause-toggle");
  const resetGame=document.querySelector("#reset-game");
  const exitGame=document.querySelector("#exit-game");

  manager=new ExperienceManager({canvas,status,storage:new LocalStore()});
  let running=false;
  let paused=false;
  let overlayAction="play";
  let engineReady=false;
  let transitioning=false;

  const playIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" fill="currentColor" stroke="none"/></svg>';
  const pauseIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14M16 5v14"/></svg>';

  function setPauseButton(isPaused){
    paused=isPaused;
    pauseToggle.innerHTML=isPaused?playIcon:pauseIcon;
    pauseToggle.setAttribute("aria-label",isPaused?"Resume":"Pause");
    pauseToggle.title=isPaused?"Resume":"Pause";
  }

  function formatRoundTime(milliseconds){
    const seconds=Math.max(0,Math.floor((milliseconds||0)/1000));
    const minutes=Math.floor(seconds/60);
    return minutes+":"+String(seconds%60).padStart(2,"0");
  }

  function showOverlay({kicker,title,copy,button,action="play",summary=null,rules=false}){
    overlayAction=action;
    overlayKicker.textContent=kicker;
    overlayTitle.textContent=title;
    overlayCopy.textContent=copy||"";
    overlayCopy.hidden=rules||!copy;
    overlayRules.hidden=!rules;
    overlaySummary.hidden=!summary;
    if(summary){
      summaryPoints.textContent=String(summary.points??0);
      summaryLives.textContent=String(summary.lives??0);
      summaryTime.textContent=formatRoundTime(summary.timeMs);
    }
    startGame.innerHTML=playIcon+'<span>'+button+'</span>';
    startGame.setAttribute("aria-label",button);
    startGame.disabled=false;
    transitioning=false;
    overlay.hidden=false;
    overlay.classList.remove("fade-away");
    controls.hidden=true;
    requestAnimationFrame(()=>manager.active?.resize?.());
  }

  function hideOverlay(){
    overlay.classList.add("fade-away");
    window.setTimeout(()=>{
      overlay.hidden=true;
      overlay.classList.remove("fade-away");
    },360);
  }

  const introOverlay={
    kicker:"A small game of timing",
    title:"Ball n Wall",
    copy:"",
    button:"Play",
    action:"play",
    rules:true
  };

  const loading=manager.load(createGame01,{id:"game-01",version:"1.0.2"}).then(()=>{
    engineReady=true;
    showOverlay(introOverlay);
  }).catch(error=>{
    overlayKicker.textContent="The game could not load";
    overlayTitle.textContent="Try again";
    overlayCopy.textContent="The game did not initialise. Refresh this page to try again.";
    startGame.disabled=true;
    console.error(error);
  });

  canvas.addEventListener("experiencelevelcomplete",event=>{
    manager.pause();
    running=false;
    const completed=event.detail?.level||1;
    showOverlay({
      kicker:"Level complete",
      title:"Level "+completed+" cleared",
      copy:completed===1
        ?"The first perimeter is open. The next level adds two highlighted blocks to both the north and south walls. You also earn one extra life."
        :"The added wall blocks are broken. The next level changes the deflector into a triangle, and you earn another life.",
      button:"Next level",
      action:"next",
      summary:event.detail?.summary
    });
  });

  canvas.addEventListener("experiencecampaigncomplete",event=>{
    manager.pause();
    running=false;
    showOverlay({
      kicker:"Three levels complete",
      title:"Ball n Wall cleared",
      copy:"You broke every wall across all three variations. Start a fresh run to play again.",
      button:"Play again",
      action:"restart",
      summary:event.detail?.summary
    });
  });

  canvas.addEventListener("experiencegameover",event=>{
    manager.pause();
    running=false;
    showOverlay({
      kicker:"Round complete",
      title:"Ball n Wall",
      copy:"The centre caught the ball. Your round summary is below.",
      button:"Play again",
      action:"restart",
      summary:event.detail
    });
  });

  startGame.addEventListener("click",async()=>{
    if(transitioning)return;
    transitioning=true;
    startGame.disabled=true;
    await loading;
    if(!engineReady){
      transitioning=false;
      startGame.disabled=false;
      return;
    }

    let actionSucceeded=true;
    if(overlayAction==="next"){
      actionSucceeded=Boolean(manager.active?.nextLevel?.());
    }else if(overlayAction==="restart"){
      manager.active?.restart?.();
      actionSucceeded=Boolean(manager.active?.launch?.());
    }else{
      actionSucceeded=Boolean(manager.active?.launch?.());
    }

    if(!actionSucceeded){
      transitioning=false;
      startGame.disabled=false;
      return;
    }
    hideOverlay();
    controls.hidden=false;
    pauseToggle.disabled=false;
    resetGame.disabled=false;
    setPauseButton(false);
    manager.start();
    running=true;
  });

    pauseToggle.addEventListener("click",()=>{
    if(!running)return;
    if(paused){
      manager.start();
      setPauseButton(false);
    }else{
      manager.pause();
      setPauseButton(true);
    }
  });

  resetGame.addEventListener("click",()=>{
    manager.pause();
    manager.active?.restart?.();
    running=false;
    setPauseButton(false);
    showOverlay(introOverlay);
  });

  exitGame.addEventListener("click",()=>{
    manager.pause();
    window.top.location.replace("https://khelkhojlabs.in/make/");
  });

  document.addEventListener("fullscreenchange",()=>manager.active?.resize?.());
  window.addEventListener("resize",()=>manager.active?.resize?.());
  if(window.visualViewport)window.visualViewport.addEventListener("resize",()=>manager.active?.resize?.());
  document.addEventListener("visibilitychange",()=>{
    if(document.hidden&&running&&!paused){
      manager.pause();
      setPauseButton(true);
    }
  });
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
  const finger=document.querySelector("#finger-tool");
  const colour=document.querySelector("#draw-colour");
  const thickness=document.querySelector("#draw-thickness");
  const thicknessValue=document.querySelector("#thickness-value");
  const key="khel-khoj-drawing-v1";
  let activeTool="pencil",drawing=false,last=null,saveAfterStroke=false;
  function setTool(tool){
    activeTool=tool;
    pencil.classList.toggle("selected",tool==="pencil");
    eraser.classList.toggle("selected",tool==="eraser");
    finger.classList.toggle("selected",tool==="finger");
    pencil.setAttribute("aria-pressed",String(tool==="pencil"));
    eraser.setAttribute("aria-pressed",String(tool==="eraser"));
    finger.setAttribute("aria-pressed",String(tool==="finger"));
    canvas.classList.toggle("eraser-cursor",tool==="eraser");
    canvas.classList.toggle("pencil-cursor",tool==="pencil");
    workspace.classList.toggle("finger-mode",tool==="finger");
  }
  pencil.addEventListener("click",()=>setTool("pencil"));
  setTool("pencil");
  eraser.addEventListener("click",()=>setTool("eraser"));
  finger.addEventListener("click",()=>setTool(activeTool==="finger"?"pencil":"finger"));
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
  function fingerColour(p){
    // A lightweight 2-D colour field: horizontal position selects hue,
    // vertical position gently shifts lightness. No image or shader is generated.
    const nx=p.x/canvas.width-0.5;
    const ny=p.y/canvas.height-0.5;
    const angle=Math.atan2(nx,-ny)*180/Math.PI;
    const hue=(angle+360)%360;
    const radius=Math.min(1,Math.hypot(nx,ny)/Math.SQRT1_2);
    const saturation=52+radius*38;
    return "hsl("+hue.toFixed(1)+" "+saturation.toFixed(1)+"% 50%)";
  }
  function configureStroke(p){
    const scale=canvas.width/canvas.getBoundingClientRect().width;
    ctx.globalCompositeOperation=activeTool==="eraser"?"destination-out":"source-over";
    ctx.strokeStyle=activeTool==="finger"?fingerColour(p):colour.value;
    ctx.lineWidth=Number(thickness.value)*scale*(activeTool==="eraser"?3:activeTool==="finger"?3.2:1);
    if(activeTool==="finger")ctx.lineWidth=Math.max(ctx.lineWidth,16*scale);
    ctx.lineCap="round";ctx.lineJoin="round";
    ctx.globalAlpha=activeTool==="eraser"?1:activeTool==="finger"?.88:.82;
  }
  canvas.addEventListener("pointerdown",event=>{
    event.preventDefault();prompt?.classList.add("gone");restingPencil?.classList.add("gone");drawing=true;canvas.setPointerCapture(event.pointerId);
    last=point(event);
    configureStroke(last);
    ctx.beginPath();ctx.moveTo(last.x,last.y);ctx.lineTo(last.x+.01,last.y+.01);ctx.stroke();
  });
  canvas.addEventListener("pointermove",event=>{
    if(!drawing)return;event.preventDefault();
    const next=point(event);
    if(activeTool==="finger")configureStroke({x:(last.x+next.x)/2,y:(last.y+next.y)/2});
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
