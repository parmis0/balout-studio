import * as THREE from 'three';
import { loadPanorama } from '../shared/baked-light.js';
import { withGltfLoader } from '../shared/loaders.js';
import { createPaint, FINISHES, loadOcclusion, setTextureFolder } from './finishes.js';

const DOOR_WIDTH = 0.397;

/** Turn and tilt of the door, distance of the camera and the point it looks at. */
const VIEWS = {
  front: { turn: -0.38, tilt: 0, distance: 2.55, focus: new THREE.Vector3() },
  edge: {
    turn: 1.25,
    tilt: 0.22,
    distance: 0.95,
    focus: new THREE.Vector3(-DOOR_WIDTH / 2, 0.14, 0),
  },
  back: { turn: Math.PI - 0.4, tilt: 0, distance: 2.55, focus: new THREE.Vector3() },
};

/** The kitchen is very warm and would tint every swatch, so its light is made almost neutral. */
function neutralize([r, g, b]) {
  const gray = 0.95 * (0.3 * r + 0.6 * g + 0.1 * b);
  return [gray + r * 0.05, gray + g * 0.05, gray + b * 0.05];
}

function createHardwareMaterial(name) {
  const metals = {
    M_Brass: { color: 0xb49a72, roughness: 0.26 },
    M_Nickel: { color: 0xc9c8c5, roughness: 0.24 },
  };
  return metals[name]
    ? new THREE.MeshStandardMaterial({ ...metals[name], metalness: 1, envMapIntensity: 1.5 })
    : new THREE.MeshStandardMaterial({ color: 0x17120d, roughness: 0.95 });
}

/** Soft contact shadow that turns with the door. */
function createShadow() {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1.3, 1),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { strength: { value: 1 } },
      vertexShader: `
        varying vec2 p;
        void main() {
          p = position.xy;
          gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
        }`,
      fragmentShader: `
        varying vec2 p;
        uniform float strength;
        float boxDistance( vec2 q, vec2 size ) {
          q = abs( q ) - size;
          return length( max( q, 0.0 ) ) + min( max( q.x, q.y ), 0.0 );
        }
        void main() {
          float contact = 0.55 * exp( -max( boxDistance( p, vec2( 0.198, 0.009 ) ), 0.0 ) * 55.0 );
          float soft = 0.26 * exp( -max( boxDistance( p + vec2( -0.03, -0.05 ), vec2( 0.17, 0.04 ) ), 0.0 ) * 13.0 );
          float edge = smoothstep( 0.5, 0.3, length( p * vec2( 0.78, 1.0 ) ) );
          gl_FragColor = vec4( 0.2, 0.14, 0.09, ( contact + soft ) * strength * edge );
        }`,
    }),
  );
  mesh.rotation.order = 'YXZ';
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = -0.359;
  return mesh;
}

/** The sample door of the materials section, see shared/engines.js. Wood photos come when picked. */
export function createDoor({ canvas, view, files, emit }) {
  setTextureFolder(`${files.assets}3d/door/`);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 1, 0.05, 20);
  const turntable = new THREE.Group();
  scene.add(turntable);

  let renderer;
  let bodies;
  let handle;
  let shadow;
  let isReady = false;

  let wanted = null; // the latest { materialId, swatch }
  let finishId = 0; // raised on every change, so a slow one knows it is outdated

  let pose = VIEWS.front;
  const shown = { turn: pose.turn, tilt: pose.tilt, distance: pose.distance };
  const focus = new THREE.Vector3();
  const focusInWorld = new THREE.Vector3();

  const pointer = { x: 0, y: 0 }; // from the middle of the stage, -0.5 to 0.5
  let userTurn = 0;
  let isHeld = false; // by the visitor's finger

  let isVisible = false;
  let framesLeft = 60; // the door is drawn only while something moves

  const requestFrames = (count) => {
    framesLeft = count;
  };

  /* ---------- finish ---------- */

  async function applyFinish({ materialId, swatch }) {
    const id = ++finishId;
    const finish = await FINISHES[materialId](swatch);
    const occlusion = await loadOcclusion(finish.body);
    if (id !== finishId) return;

    const surfaces = {
      D_front: finish.front,
      D_edge: finish.edge ?? finish.front,
      D_back: finish.back,
      D_cup: createPaint(0x9a7a50, { roughness: 0.9 }), // raw board in the hinge holes
    };
    new Set(Object.values(surfaces)).forEach((material) => {
      material.aoMap = occlusion;
      material.aoMapIntensity = 0.6;
    });

    const outdated = new Set();
    for (const [name, body] of Object.entries(bodies)) {
      body.visible = name === finish.body;
      if (!body.visible) continue;
      body.traverse((mesh) => {
        if (!mesh.isMesh) return;
        mesh.userData.surface ??= mesh.material.name;
        outdated.add(mesh.material);
        mesh.material = surfaces[mesh.userData.surface] ?? finish.front;
      });
    }
    outdated.forEach((material) => material.dispose());
    requestFrames(60);
  }

  /* ---------- frame ---------- */

  const easing = view.reducedMotion ? 1 : 0.08;
  const approach = (value, goal) => value + (goal - value) * easing;

  function renderFrame() {
    const isEdge = pose === VIEWS.edge;
    shown.turn = approach(shown.turn, pose.turn + userTurn + (isHeld ? 0 : pointer.x * 0.5));
    shown.tilt = approach(shown.tilt, pose.tilt + pointer.y * 0.18);
    shown.distance = approach(shown.distance, pose.distance);
    turntable.rotation.set(shown.tilt, shown.turn, 0);

    handle.visible = !isEdge;
    shadow.rotation.y = shown.turn;
    const { strength } = shadow.material.uniforms;
    strength.value = approach(strength.value, isEdge ? 0 : 1);

    focus.lerp(pose.focus, easing);
    focusInWorld.copy(focus).applyEuler(turntable.rotation);
    // On short stages (phones) a note covers the lower edge: step back and lift the door clear of it.
    const isLow = view.height < 440 && !isEdge;
    if (isLow) focusInWorld.y -= 0.07;
    camera.position.set(
      focusInWorld.x,
      focusInWorld.y + 0.06,
      focusInWorld.z + shown.distance * (isLow ? 1.14 : 1),
    );
    camera.lookAt(focusInWorld);
    renderer.render(scene, camera);
  }

  function loop() {
    if (!isVisible) return;
    if (isReady && (framesLeft > 0 || isHeld)) {
      renderFrame();
      framesLeft--;
    }
    requestAnimationFrame(loop);
  }

  function resize() {
    const { width, height } = view;
    if (!width || !renderer) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    requestFrames(20);
  }

  /* ---------- build ---------- */

  async function loadEnvironment() {
    const panorama = await loadPanorama(`${files.assets}3d/lm/env-m`, neutralize);
    const pmrem = new THREE.PMREMGenerator(renderer);
    const { texture } = pmrem.fromEquirectangular(panorama);
    pmrem.dispose();
    panorama.dispose();
    return texture;
  }

  function addLights() {
    const key = new THREE.DirectionalLight(0xfffaf4, 2);
    key.position.set(-1.4, 1.8, 2.2);
    const fill = new THREE.DirectionalLight(0xeaf0ff, 0.5);
    fill.position.set(2, 0.6, 1);
    scene.add(key, fill);
  }

  async function build() {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.debug.checkShaderErrors = import.meta.env.DEV;
    renderer.setPixelRatio(view.pixelRatio);
    renderer.toneMapping = THREE.NeutralToneMapping; // keeps the swatch colours true

    const [gltf, environment] = await Promise.all([
      withGltfLoader((loader) => loader.loadAsync(files.model), { workers: 1 }),
      loadEnvironment(),
    ]);
    scene.environment = environment;
    scene.environmentIntensity = 1.15;
    addLights();

    const getPart = (name) => gltf.scene.getObjectByName(name);
    bodies = { A: getPart('D_A'), B: getPart('D_B'), C: getPart('D_C') };
    const hinges = getPart('D_hinges');
    handle = getPart('D_handle');
    for (const hardware of [hinges, handle]) {
      hardware.traverse((mesh) => {
        if (mesh.isMesh) mesh.material = createHardwareMaterial(mesh.material.name);
      });
    }
    for (const body of Object.values(bodies)) body.visible = false;
    turntable.add(...Object.values(bodies), hinges, handle);
    shadow = createShadow();
    scene.add(shadow);

    isReady = true;
    resize();
    if (wanted) await applyFinish(wanted);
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
      requestFrames(60);
      requestAnimationFrame(loop);
    },
    pointer(position) {
      Object.assign(pointer, position);
      requestFrames(40);
    },
    hold(held) {
      isHeld = held;
    },
    turn(angle) {
      userTurn = angle;
    },
    pose(name) {
      pose = VIEWS[name];
      userTurn = 0;
      requestFrames(80);
    },
    finish(finish) {
      wanted = finish;
      if (isReady) applyFinish(finish);
    },
  };

  build().catch((error) => console.warn('The door model is unavailable.', error));

  return { receive: (name, detail) => receivers[name](detail) };
}
