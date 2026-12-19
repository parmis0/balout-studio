import { ENGINES } from './engines.js';

/* Runs one 3D scene off the page's own thread, so scrolling and typing never wait for it.
   Started by run-scene.js; every scene gets a worker of its own from this same file. */

let engine;

self.addEventListener('message', ({ data: [name, detail] }) => {
  if (name !== 'start') {
    engine.receive(name, detail);
    return;
  }
  const { scene, ...options } = detail;
  engine = ENGINES[scene]({ ...options, emit: (...message) => self.postMessage(message) });
});

// Some browsers have workers but no 3D in them; the page then runs the scene itself.
self.postMessage(['boot', Boolean(new OffscreenCanvas(1, 1).getContext('webgl2'))]);
