(function registerImisServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  if (/\/dashboard\.html$/i.test(String(location.pathname || ""))) return;
  window.addEventListener("load", function onLoad() {
    navigator.serviceWorker.register("/sw.js?v=126", { scope: "/" }).catch(function onSwError() {
      // Silent — offline mode is optional enhancement.
    });
  });
})();
