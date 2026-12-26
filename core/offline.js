export async function registerOfflineSupport() {
  if(!("serviceWorker" in navigator)) return false;
  try { await navigator.serviceWorker.register("./service-worker.js",{scope:"./"}); return true; }
  catch(error) { console.warn("Offline registration failed",error); return false; }
}