import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { gsap } from 'gsap';
import { KITCHEN_PARTS, OPEN_ALL_DOORS } from '../../data/kitchen-parts.js';
import {
  addInside,
  completeLightmaps,
  loadBakedLight,
  loadKitchenModel,
  loadSceneData,
} from './assets.js';
import { CameraRig, getPanelOffset } from './camera-rig.js';
import { Doors } from './doors.js';
import { MarkerTracker } from './marker-tracker.js';
import { createKitchenMaterials } from './materials.js';
import { warmUp } from './warm-up.js';

const EXPOSURE = 1.9; // matched by eye to the Cycles render of the hero
const ENVIRONMENT_INTENSITY = 0.8;
const TOUR_STOP = 6.5; // seconds per part
const INSIDE_PATIENCE = 4; // seconds a door waits for what is behind it
const AT_REST = 0.0005; // smallest lean of the camera that is worth a new picture

/** Promise.withResolvers() for browsers that do not have it yet. */
function deferred() {
  let resolve;
  const promise = new Promise((done) => (resolve = done));
  return { promise, resolve };
}

/**
 * The 3D kitchen, see shared/engines.js.
 *
 * @param {object} options
 * @param {HTMLCanvasElement | OffscreenCanvas} options.canvas
 * @param {object} options.view what the page knows about the screen, see getView() in index.js
 * @param {object} options.files addresses of the assets folder and of the model
 * @param {(name: string, detail?: unknown) => void} options.emit
 */
export function createKitchen({ canvas, view, files, emit }) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(view.pixelRatio);
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = EXPOSURE;
  renderer.debug.checkShaderErrors = import.meta.env.DEV; // the check waits for the graphics card

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#0d0a08');

  let rig;
  let doors;
  let markers;
  let solids;
  let hitboxes;
  let homeShot;
  let cameras;

  /** 'loading' | 'intro' | 'overview' | 'focus' */
  let mode = 'loading';
  let currentIndex = -1;
  let visitId = 0; // raised on every move, so an interrupted one knows it is outdated
  let allOpen = false;
  let tourTimer = null;
  let isTouring = false;
  let isVisible = true;
  let needsFrame = true; // something changed that does not move by itself

  /* ---------- shots ---------- */

  const toVector = (coordinates) => new THREE.Vector3(...coordinates);

  /** A camera name from Blender, or an explicit { position, target, fov }. */
  function getShot(camera) {
    if (typeof camera !== 'string') {
      const { position, target, fov } = camera;
      return { position: toVector(position), target: toVector(target), fov };
    }
    const authored = cameras[camera];
    return {
      position: toVector(authored.position_threejs),
      target: toVector(authored.target_threejs),
      fov: authored.fov_vertical_deg_16x9,
    };
  }

  /* ---------- navigation ---------- */

  const { promise: insideDone, resolve: finishInside } = deferred();

  /** An open door should not show an empty cabinet, but it does not wait forever either. */
  const insideOrPatience = () =>
    Promise.race([insideDone, new Promise((done) => gsap.delayedCall(INSIDE_PATIENCE, done))]);

  const isLoading = () => mode === 'loading';

  function setAllOpen(open) {
    allOpen = open;
    emit('kitchen:open-all', open);
  }

  async function focusPart(index) {
    if (isLoading()) return;
    const visit = ++visitId;
    const part = KITCHEN_PARTS[index];
    currentIndex = index;
    mode = 'focus';
    setAllOpen(false);
    emit('kitchen:focus', index);
    doors.closeAll({ except: part.objects });

    await rig.flyTo(getShot(part.camera), { offset: getPanelOffset(view) });
    if (visit !== visitId) return;
    await insideOrPatience();
    if (visit !== visitId) return;
    doors.open(part.objects, { stagger: 0.35 });
    if (isTouring) tourTimer = gsap.delayedCall(TOUR_STOP, continueTour);
  }

  function showOverview() {
    if (isLoading()) return;
    visitId++;
    mode = 'overview';
    currentIndex = -1;
    emit('kitchen:overview');
    doors.closeAll();
    rig.flyTo(homeShot, { duration: 2.4 });
  }

  function setTour(running) {
    isTouring = running;
    if (!running) tourTimer?.kill();
    emit('kitchen:tour', running);
  }

  function continueTour() {
    if (!isTouring) return;
    if (currentIndex < KITCHEN_PARTS.length - 1) {
      focusPart(currentIndex + 1);
    } else {
      setTour(false);
      showOverview();
    }
  }

  /** Moves the visitor makes; they all end the tour. */
  const goTo = (index) => {
    setTour(false);
    focusPart(index);
  };
  const goBy = (step) => goTo((currentIndex + step + KITCHEN_PARTS.length) % KITCHEN_PARTS.length);
  const goBack = () => {
    setTour(false);
    showOverview();
  };

  function toggleTour() {
    if (isLoading()) return;
    if (isTouring) {
      goBack();
      return;
    }
    setTour(true);
    focusPart(0);
  }

  async function toggleAll() {
    if (isLoading()) return;
    setTour(false);
    if (mode === 'focus') showOverview();
    setAllOpen(!allOpen);
    if (!allOpen) {
      doors.closeAll();
      return;
    }
    await insideOrPatience();
    if (allOpen) doors.open(OPEN_ALL_DOORS, { delay: 0.6, stagger: 0.12 });
  }

  /* ---------- pointer ---------- */

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const lookAround = { x: 0, y: 0, goalX: 0, goalY: 0 };

  const getCabinetCode = (name) => name.match(/Cabinet_[A-Z]\d\d/)?.[0];

  /** Index of the part at a point of the canvas (0 to 1 from the top left), or -1. */
  function pickPart({ x, y }) {
    pointer.set(x * 2 - 1, y * -2 + 1);
    raycaster.setFromCamera(pointer, rig.camera);
    const [hit] = raycaster.intersectObjects(hitboxes, false);
    if (!hit) return -1;
    const code = getCabinetCode(hit.object.name);
    return KITCHEN_PARTS.findIndex(({ objects }) =>
      objects.some((name) => getCabinetCode(name) === code),
    );
  }

  /* ---------- frame ---------- */

  function resize() {
    renderer.setSize(view.width, view.height, false);
    rig.setSize(view.width, view.height);
    if (mode === 'focus') rig.offset = getPanelOffset(view);
    rig.apply();
    needsFrame = true;
  }

  /** In the overview the camera leans gently towards the pointer. Returns whether it still moves. */
  function applyLookAround() {
    const { camera, target } = rig;
    const dx = lookAround.goalX - lookAround.x;
    const dy = lookAround.goalY - lookAround.y;
    lookAround.x += dx * 0.03;
    lookAround.y += dy * 0.03;
    camera.position.x += lookAround.x * 0.12;
    camera.position.y -= lookAround.y * 0.06;
    camera.lookAt(target);
    return Math.abs(dx) > AT_REST || Math.abs(dy) > AT_REST;
  }

  const timer = new THREE.Timer();
  let wasMoving = false;

  /** Draws only while something moves; otherwise the last picture stays on screen. */
  function renderFrame(now) {
    timer.update(now);
    if (!isVisible) return;
    const doorsMove = doors.update(Math.min(timer.getDelta(), 0.05));
    rig.apply();
    const leans = mode === 'overview' && !view.reducedMotion && applyLookAround();

    const isMoving = rig.isFlying || doorsMove || leans;
    // One more picture after the last movement, to settle the markers.
    if (!isMoving && !wasMoving && !needsFrame) return;
    const isLast = !isMoving;
    wasMoving = isMoving;
    needsFrame = false;

    const pixelRatio = isLast ? view.stillPixelRatio : view.pixelRatio;
    if (renderer.getPixelRatio() !== pixelRatio) renderer.setPixelRatio(pixelRatio);
    renderer.render(scene, rig.camera);
    emit('markers', markers.locate(rig.camera, solids, { ...view, force: isLast }));
  }

  /* ---------- start ---------- */

  const { promise: lightModel, resolve: receiveLightModel } = deferred();
  const { promise: insideModel, resolve: receiveInsideModel } = deferred();

  function getAnchors(items) {
    const targets = Object.fromEntries(
      items.map(({ object, focus_target_threejs: point }) => [object, point]),
    );
    return KITCHEN_PARTS.map(({ id, objects, camera }) => {
      const point = targets[objects[0]];
      const anchor = point ? toVector(point) : getShot(camera).target;
      if (id === 'lift') anchor.y += 0.06; // sits on the brass line
      return anchor;
    });
  }

  /** Reflections come from a panorama of this kitchen, or from a neutral room if it is missing. */
  function setEnvironment(panorama) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    if (panorama) {
      scene.environment = pmrem.fromEquirectangular(panorama).texture;
      scene.environmentIntensity = ENVIRONMENT_INTENSITY;
      panorama.dispose();
    } else {
      scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    }
    pmrem.dispose();
  }

  async function start() {
    const report = (part) => (result) => {
      emit('kitchen:progress', { part, value: 1 });
      return result;
    };
    const lightJob = loadBakedLight(files.assets, view.isSmall).then(report('light'));
    const modelJob = loadKitchenModel(lightModel, files.full).then(report('scene'));

    const sceneData = await loadSceneData(files.assets);
    ({ cameras } = sceneData);
    homeShot = getShot('CAM_Hero');
    rig = new CameraRig(homeShot, view);
    markers = new MarkerTracker(getAnchors(sceneData.items));

    const [{ panorama, lightmaps }, gltf] = await Promise.all([lightJob, modelJob]);
    setEnvironment(panorama);
    const moverNames = new Set(sceneData.items.map(({ object }) => object));
    const kitchen = createKitchenMaterials({ lightmaps, moverNames });
    kitchen.prepare(gltf.scene);
    ({ hitboxes, solids } = kitchen);
    doors = new Doors(gltf, sceneData.items, kitchen.blendByMover, view);
    scene.add(gltf.scene);

    rig.jumpTo(getShot('CAM_Overview'));
    resize();
    await warmUp(renderer, scene, rig.camera);
    renderer.setAnimationLoop(renderFrame);
    emit('kitchen:ready');

    // The visitor may already choose a part; that flight then takes over from this one.
    mode = 'intro';
    const visit = visitId;
    await rig.flyTo(homeShot, { duration: 4.2, ease: 'power3.inOut' });
    if (visit === visitId) {
      mode = 'overview';
      if (!allOpen) emit('kitchen:intro-done');
    }

    try {
      const inside = await addInside(insideModel, gltf.scene);
      await rig.landed(); // the rest is heavy and would make a moving camera stutter
      inside.added.forEach(kitchen.prepare);
      await warmUp(renderer, scene, rig.camera);
      inside.show();
      needsFrame = true;
    } catch (error) {
      console.warn('The cabinets stay empty.', error);
    }
    finishInside();

    await completeLightmaps(files.assets, lightmaps, view.isSmall, (texture) => {
      renderer.initTexture(texture);
      needsFrame = true;
    });
  }

  /* ---------- messages from the page ---------- */

  const receivers = {
    model: receiveLightModel,
    inside: receiveInsideModel,
    resize(newView) {
      Object.assign(view, newView);
      if (rig && doors) resize();
    },
    visible(visible) {
      isVisible = visible;
      needsFrame = true;
    },
    look({ x, y }) {
      lookAround.goalX = x;
      lookAround.goalY = y;
    },
    hover(point) {
      if (hitboxes) emit('hover', pickPart(point) > -1);
    },
    press(point) {
      if (!hitboxes) return;
      const index = pickPart(point);
      if (index > -1) goTo(index);
    },
    select: goTo,
    'kitchen:go-next': () => goBy(1),
    'kitchen:go-previous': () => goBy(-1),
    'kitchen:go-back': goBack,
    'kitchen:toggle-tour': toggleTour,
    'kitchen:toggle-all': toggleAll,
  };

  start().catch((error) => {
    console.error(error);
    emit('kitchen:failed'); // the picture of the kitchen stays
  });

  return { receive: (name, detail) => receivers[name](detail) };
}
