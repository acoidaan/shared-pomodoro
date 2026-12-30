// El navegador frena los setInterval de una pestaña en segundo plano hasta uno
// por minuto, justo donde vive un pomodoro. Los de un worker no se frenan.
const WORKER_SOURCE =
  "onmessage=(e)=>setInterval(()=>postMessage(0),e.data)";

export function startTicker(callback, intervalMs) {
  let url;
  try {
    url = URL.createObjectURL(
      new Blob([WORKER_SOURCE], { type: "text/javascript" }),
    );
    const worker = new Worker(url);
    worker.onmessage = () => callback();
    worker.postMessage(intervalMs);
    return () => {
      worker.terminate();
      URL.revokeObjectURL(url);
    };
  } catch {
    if (url) URL.revokeObjectURL(url);
    const id = window.setInterval(callback, intervalMs);
    return () => window.clearInterval(id);
  }
}
