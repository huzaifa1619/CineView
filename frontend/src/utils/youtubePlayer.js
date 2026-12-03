const API_URL = 'https://www.youtube.com/iframe_api';
let pendingApi;

export function loadYouTubePlayer() {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (!pendingApi) {
    pendingApi = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      const previousCallback = window.onYouTubeIframeAPIReady;
      const ready = () => {
        cleanup();
        resolve(window.YT);
        previousCallback?.();
      };
      const fail = () => {
        cleanup();
        script.remove();
        reject(new Error('The YouTube player API did not load.'));
      };
      const timeout = window.setTimeout(fail, 10000);
      function cleanup() {
        window.clearTimeout(timeout);
        script.onerror = null;
        if (window.onYouTubeIframeAPIReady === ready) window.onYouTubeIframeAPIReady = previousCallback;
      }
      window.onYouTubeIframeAPIReady = ready;
      script.src = API_URL;
      script.async = true;
      script.onerror = fail;
      document.head.append(script);
    }).catch((error) => {
      pendingApi = undefined;
      throw error;
    });
  }
  return pendingApi;
}
