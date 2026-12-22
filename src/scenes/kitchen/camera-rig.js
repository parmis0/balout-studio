import * as THREE from 'three';
import { gsap } from 'gsap';

const CENTERED = { x: 0, y: 0 };
const AUTHORED_ASPECT = 16 / 9;

/** Shift of the framed subject away from the details panel, as a share of the screen. */
export function getPanelOffset({ isFlat, isSmall }) {
  if (isFlat) return { x: 0.14, y: 0 };
  return isSmall ? { x: 0, y: 0.08 } : { x: 0.17, y: 0 };
}

/** The cameras were framed for 16:9; narrower screens keep the same horizontal framing. */
function fitFov(verticalFov, aspect) {
  if (aspect >= AUTHORED_ASPECT) return verticalFov;
  const half = THREE.MathUtils.degToRad(verticalFov) / 2;
  const horizontal = 2 * Math.atan(Math.tan(half) * AUTHORED_ASPECT);
  const vertical = 2 * Math.atan(Math.tan(horizontal / 2) / aspect);
  return Math.min(THREE.MathUtils.radToDeg(vertical), aspect < 1 ? 82 : 70);
}

/** Moves one camera between shots. A shot is { position, target, fov }. */
export class CameraRig {
  camera = new THREE.PerspectiveCamera(50, 1, 0.02, 50);
  target = new THREE.Vector3();
  offset = { ...CENTERED };
  #position = new THREE.Vector3();
  #fov = 50;
  #size = { width: 1, height: 1 };
  #flight = null;
  #arrival = null;
  #home;
  #reducedMotion;

  /** `home` is the overview shot; long flights swing towards it. */
  constructor(home, { reducedMotion }) {
    this.#home = home;
    this.#reducedMotion = reducedMotion;
  }

  get isFlying() {
    return Boolean(this.#flight?.isActive());
  }

  setSize(width, height) {
    this.#size = { width, height };
    this.camera.aspect = width / height;
  }

  jumpTo({ position, target, fov }) {
    this.#position.copy(position);
    this.target.copy(target);
    this.#fov = fov;
  }

  /** Resolves on arrival, and also when another flight takes over. */
  flyTo(shot, { duration, ease = 'power2.inOut', offset = CENTERED } = {}) {
    this.#flight?.kill();
    const from = {
      position: this.#position.clone(),
      target: this.target.clone(),
      fov: this.#fov,
      offset: { ...this.offset },
    };
    const distance = from.position.distanceTo(shot.position);

    // Long moves swing back towards the middle of the room, so they read like a dolly, not a zoom.
    const control = from.position.clone().lerp(shot.position, 0.5);
    if (distance > 1.1) {
      control.lerp(this.#home.position, 0.32).add(new THREE.Vector3(0, 0.12, 0));
    }
    const path = new THREE.QuadraticBezierCurve3(from.position, control, shot.position);
    const easeTarget = gsap.parseEase('power1.out');
    const lerp = THREE.MathUtils.lerp;
    const time = duration ?? THREE.MathUtils.clamp(1.6 + distance * 0.45, 2, 3.4);
    const progress = { value: 0 };

    this.#arrival = new Promise((resolve) => {
      this.#flight = gsap.to(progress, {
        value: 1,
        duration: this.#reducedMotion ? 0.01 : time,
        ease,
        onUpdate: () => {
          const t = progress.value;
          path.getPoint(t, this.#position);
          // The target leads a little: the camera looks before it travels.
          this.target.lerpVectors(from.target, shot.target, easeTarget(t));
          this.#fov = lerp(from.fov, shot.fov, t);
          this.offset.x = lerp(from.offset.x, offset.x, t);
          this.offset.y = lerp(from.offset.y, offset.y, t);
        },
        onComplete: resolve,
        onInterrupt: resolve,
      });
    });
    return this.#arrival;
  }

  /** Resolves when the camera stands still, also when one flight follows another. */
  async landed() {
    let arrival;
    do {
      arrival = this.#arrival;
      await arrival;
    } while (arrival !== this.#arrival);
  }

  /** Writes the current shot into the camera. Call it every frame. */
  apply() {
    const { camera, offset, target } = this;
    const { width, height } = this.#size;
    camera.position.copy(this.#position);
    camera.fov = fitFov(this.#fov, camera.aspect);
    if (offset.x || offset.y) {
      camera.setViewOffset(width, height, offset.x * width, offset.y * height, width, height);
    } else {
      camera.clearViewOffset();
    }
    camera.updateProjectionMatrix();
    camera.lookAt(target);
  }
}
