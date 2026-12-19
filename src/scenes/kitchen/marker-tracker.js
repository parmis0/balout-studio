import * as THREE from 'three';

const OCCLUSION_INTERVAL = 280; // ms
const CLEARANCE = 0.38; // metres in front of a marker that do not count as hiding it

/** Finds out where on the screen the marked points of the kitchen are. */
export class MarkerTracker {
  #anchors;
  #hidden = [];
  #lastCheck = 0;
  #raycaster = new THREE.Raycaster();
  #point = new THREE.Vector3();

  /** `anchors`: one Vector3 per part. */
  constructor(anchors) {
    this.#anchors = anchors;
  }

  /** Looks for solid geometry in front of the points. Costly, so only a few times a second. */
  #checkOcclusion(camera, solids) {
    this.#lastCheck = performance.now();
    this.#hidden = this.#anchors.map((anchor) => {
      const direction = this.#point.copy(anchor).sub(camera.position);
      const distance = direction.length();
      this.#raycaster.set(camera.position, direction.normalize());
      this.#raycaster.far = Math.max(0, distance - CLEARANCE);
      return this.#raycaster.intersectObjects(solids, false).length > 0;
    });
  }

  /** Position in CSS pixels and visibility of every point, for Markers.place(). */
  locate(camera, solids, { width, height, force }) {
    if (force || performance.now() - this.#lastCheck > OCCLUSION_INTERVAL) {
      this.#checkOcclusion(camera, solids);
    }
    return this.#anchors.map((anchor, i) => {
      const { x, y, z } = this.#point.copy(anchor).project(camera);
      return {
        left: ((x + 1) / 2) * width,
        top: ((1 - y) / 2) * height,
        isOff: !(z < 1 && Math.abs(x) < 1.05 && Math.abs(y) < 1.05),
        isBehind: this.#hidden[i],
        isFlipped: x > 0.55,
      };
    });
  }
}
