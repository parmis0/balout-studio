import { createCabinet } from '../cabinet/engine.js';
import { createDoor } from '../door/engine.js';
import { createKitchen } from '../kitchen/engine.js';

/**
 * Everything that needs three.js. An engine draws one scene on a canvas and may not touch the page,
 * because it normally runs in a worker: it hears about the page through `receive(name, detail)` and
 * answers through `emit(name, detail)`.
 */
export const ENGINES = { kitchen: createKitchen, cabinet: createCabinet, door: createDoor };
