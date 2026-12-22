import { ASSETS } from '../../lib/assets.js';

const absolute = (url) => new URL(url, document.baseURI).href;

/**
 * Starts a 3D scene on a canvas: in a worker, or on the page where the browser cannot draw in one.
 *
 * @param {'kitchen' | 'cabinet' | 'door'} scene
 * @param {object} options
 * @param {HTMLCanvasElement} options.canvas
 * @param {() => object} options.getView size and kind of the screen; workers cannot see it
 * @param {Record<string, string>} options.models addresses of the models
 * @param {(name: string, detail: unknown) => void} options.receive gets the messages of the scene
 * @param {(error: unknown) => void} [options.onFail] the scene could not start, or stopped working
 * @returns {(name: string, detail?: unknown) => void} sends a message to the scene
 */
export function runScene(scene, { canvas, getView, models, receive, onFail = console.error }) {
  const waiting = []; // messages sent before the scene is there
  let deliver = (...message) => waiting.push(message);

  const getOptions = () => ({
    view: getView(),
    files: {
      assets: absolute(ASSETS),
      ...Object.fromEntries(Object.entries(models).map(([key, url]) => [key, absolute(url)])),
    },
  });
  const connect = (newDeliver) => {
    deliver = newDeliver;
    waiting.forEach((message) => deliver(...message));
  };

  async function runHere() {
    const { ENGINES } = await import('./engines.js');
    const engine = ENGINES[scene]({ canvas, emit: receive, ...getOptions() });
    connect(engine.receive);
  }

  function runInWorker() {
    const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
    let hasStarted = false;
    const giveUp = () => {
      worker.terminate();
      runHere().catch(onFail);
    };
    worker.addEventListener('error', (event) => {
      if (hasStarted) onFail(event.message);
      else giveUp();
    });
    worker.addEventListener('message', ({ data: [name, detail] }) => {
      if (name !== 'boot') {
        receive(name, detail);
        return;
      }
      if (!detail) {
        giveUp();
        return;
      }
      hasStarted = true;
      const surface = canvas.transferControlToOffscreen();
      worker.postMessage(['start', { scene, canvas: surface, ...getOptions() }], [surface]);
      connect((...message) => worker.postMessage(message));
    });
  }

  if (canvas.transferControlToOffscreen && typeof Worker === 'function') runInWorker();
  else runHere().catch(onFail);
  return (...message) => deliver(...message);
}
