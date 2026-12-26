(function(){
  function init(){
    const playLink=document.querySelector("[data-launch-fullscreen]");
    if(!playLink)return;
    let frame=null;
    const fallbackUrl="/play/";

    function openFallback(){
      if(frame){frame.remove();frame=null;}
      if(history.state&&history.state.kklPlayOverlay)history.replaceState({},"","/make/");
      window.location.assign(fallbackUrl);
    }

    playLink.addEventListener("click",event=>{
      if(!document.fullscreenEnabled||typeof Element.prototype.requestFullscreen!=="function")return;
      event.preventDefault();
      history.pushState({kklPlayOverlay:true},"","#play");
      frame=document.createElement("iframe");
      frame.title="Ball n Wall — Khel खोज";
      frame.src="/wp-content/plugins/khel-khoj-experiences/index.html?mode=play&autostart=1&v=19";
      frame.setAttribute("allow","fullscreen; clipboard-write; web-share");
      frame.setAttribute("allowfullscreen","");
      Object.assign(frame.style,{
        position:"fixed",inset:"0",zIndex:"2147483647",display:"block",
        width:"100vw",height:"100vh",border:"0",margin:"0",padding:"0",
        background:"#25231d"
      });
      frame.style.height="100dvh";
      document.body.appendChild(frame);
      try{
        Promise.resolve(frame.requestFullscreen()).catch(openFallback);
      }catch(error){openFallback();}
    });

    window.addEventListener("popstate",()=>{
      if(!frame)return;
      if(document.fullscreenElement===frame)document.exitFullscreen().catch(()=>{});
      frame.remove();frame=null;
    });

    // Android/browser Back may leave fullscreen before dispatching popstate.
    // A deliberate fullscreen-icon press marks its own exit and keeps the game open.
    document.addEventListener("fullscreenchange",()=>{
      if(!frame||document.fullscreenElement===frame)return;
      if(frame.dataset.kklRequestedFullscreenExit==="1"){
        delete frame.dataset.kklRequestedFullscreenExit;
        return;
      }
      frame.remove();frame=null;
      if(history.state&&history.state.kklPlayOverlay)history.back();
    });

  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});
  else init();
})();
