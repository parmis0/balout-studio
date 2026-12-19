import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { CABINET_LAYERS } from '../../data/cabinet-layers.js';
import { CLOSE_UPS } from './layout.js';
import { loadCabinet } from './model.js';

const STILL_PROGRESS = 0.72; // pose without motion
const FADED_OPACITY = 0.26;

const { clamp, smoothstep } = THREE.MathUtils;

/**
 * A base cabinet that scroll pulls apart, layer by layer, see shared/engines.js. Its light is baked
 * in Cycles for the closed and the exploded pose.
 */
export function createCabinet({ canvas, view, files, emit }) {
  /* ---------- state ---------- */

  const exploded = { value: 0 }; // shared with the shaders
  let goalProgress = view.reducedMotion ? STILL_PROGRESS : 0;
  let progress = goalProgress;
  let activeIndex = -1;

  let renderer;
  let scene;
  let camera;
  let cabinet = null;

  let isVisible = false;
  let needsRender = true;
  let lastFrame = 0;

  /** Close-up: 0 shows the whole cabinet, 1 the current layer. */
  const closeUp = {
    amount: 0,
    at: new THREE.Vector3(),
    direction: new THREE.Vector3(),
    distance: 1,
  };

  // Reused every frame.
  const lookAt = new THREE.Vector3();
  const vector = new THREE.Vector3();
  const closeUpTarget = new THREE.Vector3();
  const closeUpDirection = new THREE.Vector3();
  const UP = new THREE.Vector3(0, 1, 0);

  const isNarrow = () => camera.aspect < 1.3;

  /* ---------- frame ---------- */

  function setActiveStep(index) {
    if (index === activeIndex) return;
    activeIndex = index;
    emit('step', index);
  }

  /** Eases the close-up towards the layer's framing. `ease(k)` turns a per-frame rate into this frame's. */
  function updateCloseUp(framing, ease) {
    const { root } = cabinet;
    if (framing) {
      closeUpDirection.copy(framing.direction).transformDirection(root.matrixWorld);
      if (closeUp.amount < 0.02) {
        // Arriving from the wide view: go straight there.
        closeUp.at.copy(framing.at);
        closeUp.distance = framing.distance;
        closeUp.direction.copy(closeUpDirection);
      }
      if (closeUp.at.distanceToSquared(framing.at) > 1e-7) {
        closeUp.at.lerp(framing.at, ease(0.07));
        closeUp.distance += (framing.distance - closeUp.distance) * ease(0.07);
        needsRender = true;
      }
      if (closeUp.direction.distanceToSquared(closeUpDirection) > 1e-6) {
        closeUp.direction.lerp(closeUpDirection, ease(0.07)).normalize();
        needsRender = true;
      }
    }

    const goal = framing ? 1 : 0;
    if (Math.abs(goal - closeUp.amount) > 0.001) {
      closeUp.amount += (goal - closeUp.amount) * ease(0.06);
      needsRender = true;
    } else {
      closeUp.amount = goal;
    }
  }

  function placeCamera(framing) {
    const { root } = cabinet;
    const spread = exploded.value;
    const distance = isNarrow() ? 3.1 + spread * 1.45 : 2.75 + spread * 0.95;
    camera.position.set(Math.sin(0.5) * distance, 1.05 + spread * 0.2, Math.cos(0.5) * distance);
    lookAt.set(0, -0.06 + spread * 0.12, 0);

    if (closeUp.amount > 0) {
      root.localToWorld(closeUpTarget.copy(closeUp.at));
      // Step back a little while travelling from one layer to the next.
      const travel = framing ? closeUp.at.distanceTo(framing.at) * 0.9 : 0;
      const closeDistance = (closeUp.distance + travel) * (isNarrow() ? 1.15 : 1);
      vector.copy(closeUp.direction).multiplyScalar(closeDistance).add(closeUpTarget);
      camera.position.lerp(vector, closeUp.amount);
      lookAt.lerp(closeUpTarget, closeUp.amount);
    }
    camera.lookAt(lookAt);
    camera.updateMatrixWorld();
  }

  function poseLayers(namedLayer, ease) {
    const spread = exploded.value;
    for (const [id, layer] of Object.entries(cabinet.layers)) {
      for (const { node, offset, swing } of layer.parts) {
        node.position.copy(offset).multiplyScalar(spread);
        if (!swing) continue;
        node.quaternion.setFromAxisAngle(UP, swing.angle * spread);
        vector.copy(swing.hinge).applyQuaternion(node.quaternion);
        node.position.add(swing.hinge).sub(vector);
      }

      const isNamed = spread < 0.5 || id === namedLayer;
      const opacity = isNamed ? 1 : FADED_OPACITY - 0.12 * closeUp.amount;
      for (const material of layer.materials) {
        if (Math.abs(opacity - material.opacity) > 0.004) {
          material.opacity += (opacity - material.opacity) * ease(0.12);
          needsRender = true;
        } else {
          material.opacity = opacity;
        }
      }
      // The named layer first, the faded ones over it.
      for (const mesh of layer.meshes) mesh.renderOrder = isNamed ? 0 : 1;
    }
  }

  function placeTag(framing) {
    if (activeIndex < 0) return;
    const { root, layers } = cabinet;
    if (framing) {
      vector.copy(framing.label);
    } else {
      const layer = layers[CABINET_LAYERS[activeIndex].id];
      vector.copy(layer.offset).multiplyScalar(exploded.value).add(layer.center);
    }
    root.updateMatrixWorld();
    root.localToWorld(vector).project(camera);
    const left = (vector.x * 0.5 + 0.5) * view.width;
    const top = Math.max(38, (vector.y * -0.5 + 0.5) * view.height);
    emit('tag', { left, top });
  }

  function renderFrame(now = performance.now()) {
    // Easing per unit of time, not per frame: the same speed on a slow phone and on a 120 Hz screen.
    const frames = clamp((now - lastFrame) / 16.7, 0.25, 12);
    const ease = (rate) => 1 - (1 - rate) ** frames;
    lastFrame = now;

    if (Math.abs(goalProgress - progress) > 1e-4) {
      progress += (goalProgress - progress) * (view.reducedMotion ? 1 : ease(0.09));
      needsRender = true;
    } else {
      progress = goalProgress;
    }
    if (!needsRender) return; // nothing moved: leave the last picture on screen
    needsRender = false;

    // First it comes apart, then every layer gets an equal share of the scroll.
    exploded.value = smoothstep(progress, 0.03, 0.2);
    const share = clamp((progress - 0.22) / 0.74, 0, 1);
    const index = Math.min(CABINET_LAYERS.length - 1, Math.floor(share * CABINET_LAYERS.length));
    const namedLayer = CABINET_LAYERS[index].id;
    setActiveStep(exploded.value > 0.5 ? index : -1);
    emit('bar', progress);

    if (!cabinet) {
      needsRender = true;
      return;
    }

    // The whole cabinet is shown again at the very end.
    const hasCloseUp =
      !view.reducedMotion && activeIndex >= 0 && progress > 0.21 && progress < 0.96;
    const framing = hasCloseUp ? CLOSE_UPS[namedLayer] : null;

    cabinet.root.rotation.y = -0.55 + progress * 1.05;
    cabinet.root.updateMatrixWorld();
    updateCloseUp(framing, ease);
    placeCamera(framing);
    poseLayers(namedLayer, ease);
    placeTag(framing);
    renderer.render(scene, camera);
  }

  function loop(now) {
    if (!isVisible) return;
    renderFrame(now);
    requestAnimationFrame(loop);
  }

  /* ---------- setup ---------- */

  function resize() {
    needsRender = true;
    if (!renderer || !view.width) return;
    renderer.setSize(view.width, view.height, false);
    camera.aspect = view.width / view.height;
    camera.fov = isNarrow() ? 36 : 30;
    camera.updateProjectionMatrix();
  }

  async function build() {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.debug.checkShaderErrors = import.meta.env.DEV;
    renderer.setPixelRatio(view.pixelRatio);
    renderer.toneMapping = THREE.AgXToneMapping;
    renderer.toneMappingExposure = 1.5;
    camera = new THREE.PerspectiveCamera(30, 1, 0.05, 30);
    scene = new THREE.Scene();

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const loaded = await loadCabinet(files, view, exploded);
    scene.add(loaded.root);
    resize();
    await renderer.compileAsync(scene, camera);
    loaded.textures.forEach((texture) => renderer.initTexture(texture));
    cabinet = loaded;
    needsRender = true;
    emit('ready');
  }

  /* ---------- messages from the page ---------- */

  const receivers = {
    resize(newView) {
      Object.assign(view, newView);
      resize();
    },
    visible(visible) {
      const wasVisible = isVisible;
      isVisible = visible;
      if (!isVisible || wasVisible) return;
      needsRender = true;
      requestAnimationFrame(loop);
    },
    progress(value) {
      goalProgress = value;
    },
  };

  build().catch((error) => {
    console.warn('The cabinet model is unavailable.', error);
    emit('error');
  });
  renderFrame();

  return { receive: (name, detail) => receivers[name](detail) };
}
