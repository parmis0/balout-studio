import * as THREE from 'three';
import { gsap } from 'gsap';

const SPEED = 0.62;
const REDUCED_MOTION_SPEED = 20;

/** Plays the "open" clips of doors and drawers, forwards and backwards. */
export class Doors {
  #mixer;
  #actions = new Map();
  #blendByMover;
  #open = new Set();
  #pending = new Map();
  #reducedMotion;

  constructor(gltf, items, blendByMover, { reducedMotion }) {
    this.#reducedMotion = reducedMotion;
    this.#blendByMover = blendByMover;
    this.#mixer = new THREE.AnimationMixer(gltf.scene);
    items.forEach(({ object, clips }) => {
      const clip = THREE.AnimationClip.findByName(gltf.animations, clips.open);
      if (!clip) return;
      const action = this.#mixer.clipAction(clip);
      action.setLoop(THREE.LoopOnce, 1);
      action.clampWhenFinished = true;
      this.#actions.set(object, action);
    });
  }

  #move(name, open, delay = 0) {
    const action = this.#actions.get(name);
    if (!action || open === this.#open.has(name)) return;
    if (open) this.#open.add(name);
    else this.#open.delete(name);

    // A delayed opening must not fire after a later closing, so the pending move is always cancelled.
    this.#pending.get(name)?.kill();
    const speed = this.#reducedMotion ? REDUCED_MOTION_SPEED : SPEED;
    const start = () => {
      action.paused = false;
      action.timeScale = open ? speed : -speed;
      if (action.isRunning()) return;
      if (open && action.time >= action.getClip().duration) action.time = 0;
      action.play();
    };
    this.#pending.set(name, gsap.delayedCall(this.#reducedMotion ? 0 : delay, start));
  }

  /** Opens the doors one after another; `delay` and `stagger` are in seconds. */
  open(names, { delay = 0, stagger = 0 } = {}) {
    names.forEach((name, i) => this.#move(name, true, delay + i * stagger));
  }

  closeAll({ except = [] } = {}) {
    [...this.#open]
      .filter((name) => !except.includes(name))
      .forEach((name) => this.#move(name, false));
  }

  /** Returns whether any door moved. */
  update(deltaTime) {
    const isMoving = [...this.#actions.values()].some((action) => action.isRunning());
    if (!isMoving) return false;
    this.#mixer.update(deltaTime);
    // Blend each door's closed and open light with how far its clip has played.
    this.#blendByMover.forEach((blend, name) => {
      const action = this.#actions.get(name);
      blend.value = action
        ? THREE.MathUtils.clamp(action.time / action.getClip().duration, 0, 1)
        : 0;
    });
    return true;
  }
}
