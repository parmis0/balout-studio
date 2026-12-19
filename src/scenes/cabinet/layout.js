import { MathUtils, Vector3 } from 'three';

/* Where the parts of the cabinet go when it is pulled apart, and how the camera looks at each layer.
   Keys are the ids of data/cabinet-layers.js. Metres, in the space of the model. */

const vec = (x, y, z) => new Vector3(x, y, z);

/** Exploded offset per node (`G_<name>` in the GLB). Same numbers as pose() in build_cabinet.py. */
export const EXPLODED_OFFSETS = {
  carcass: {
    sideL: vec(-0.1, 0.11, 0),
    sideR: vec(0.1, 0.11, 0),
    carcass: vec(0, 0.11, 0),
  },
  back: { back: vec(0, 0.11, -0.36) },
  shelf: { shelf: vec(0, 0.11, 0.15) },
  doors: { doorL: vec(-0.06, 0.11, 0.46), doorR: vec(0.06, 0.11, 0.46) },
  hinges: { hinges: vec(0, 0.11, 0.2) },
  drawer: {
    drawer: vec(0, 0.11, 0.4),
    railmid: vec(0, 0.11, 0.2),
    railout: vec(0, 0.11, 0),
  },
  top: { top: vec(0, 0.4, 0) },
  base: { base: vec(0, 0, 0) },
};

/** Doors also swing open about their outer edge. */
const SWING_ANGLE = MathUtils.degToRad(62);
const HINGE_X = 0.4;
const HINGE_Z = 0.282;
export const DOOR_SWINGS = {
  doorL: { angle: -SWING_ANGLE, hinge: vec(-HINGE_X, 0, HINGE_Z) },
  doorR: { angle: SWING_ANGLE, hinge: vec(HINGE_X, 0, HINGE_Z) },
};

/** Close-up of a layer while it is being named: look at `at` from `direction`; `label` places its name. */
export const CLOSE_UPS = {
  carcass: {
    at: vec(0.4, 0.8, 0.1),
    distance: 1.35,
    direction: vec(0.6, 0.55, 0.62),
    label: vec(0.49, 0.97, -0.1),
  },
  back: {
    at: vec(0.1, 0.66, -0.63),
    distance: 1.75,
    direction: vec(0.5, 0.38, 0.72),
    label: vec(0.05, 0.97, -0.63),
  },
  shelf: {
    at: vec(0.16, 0.5, 0.28),
    distance: 1.25,
    direction: vec(0.34, 0.42, 0.84),
    label: vec(0.05, 0.6, 0.1),
  },
  doors: {
    at: vec(0.3, 0.5, 0.92),
    distance: 1.75,
    direction: vec(0.12, 0.16, 0.95),
    label: vec(0.36, 0.86, 0.92),
  },
  hinges: {
    at: vec(-0.4, 0.655, 0.46),
    distance: 0.52,
    direction: vec(0.74, 0.22, 0.64),
    label: vec(-0.4, 0.715, 0.46),
  },
  drawer: {
    at: vec(0.22, 0.78, 0.28),
    distance: 1.6,
    direction: vec(0.48, 0.3, 0.82),
    label: vec(0.1, 0.98, 0.4),
  },
  top: {
    at: vec(0.14, 1.22, 0.1),
    distance: 1.45,
    direction: vec(0.46, 0.46, 0.76),
    label: vec(0, 1.33, 0),
  },
  base: {
    at: vec(0.2, 0.07, 0.2),
    distance: 1,
    direction: vec(0.72, 0.42, 0.62),
    label: vec(-0.02, 0.19, 0.25),
  },
};
