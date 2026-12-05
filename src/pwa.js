async function registerGame() {
  const worker = navigator.serviceWorker;
  const scope = new URL('./', document.baseURI).href;
  const existing = await worker.getRegistration(scope);
  const registration = existing?.scope === scope ? existing :
    await worker.register('./sw.js', {updateViaCache:'none'});
  const notice = document.querySelector('#game-update');
  let requested = false;

  function showUpdate() {
    notice.hidden = !(worker.controller && registration.waiting);
  }
  function watchInstallation() {
    registration.installing?.addEventListener('statechange', showUpdate);
  }
  registration.addEventListener('updatefound', watchInstallation);
  watchInstallation();
  showUpdate();

  function loadUpdate() {
    if (!registration.waiting) return showUpdate();
    requested = true;
    registration.waiting.postMessage('activate-update');
  }
  notice.querySelector('button').addEventListener('click', loadUpdate);
  worker.addEventListener('controllerchange', () => {
    if (requested) location.reload();
    else showUpdate();
  });
  if (registration.waiting && matchMedia('(display-mode: standalone)').matches) loadUpdate();
  if (existing && !requested) registration.update().catch(() => {});
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) registration.update().catch(() => {});
  });
}

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  registerGame().catch(() => {});
}
