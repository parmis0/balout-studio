export const prefersReducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const hasFinePointer = matchMedia('(pointer: fine)').matches;

/** Phones, upright or held sideways. Same limits as the media queries in the hero styles. */
export const isSmallScreen = () => innerWidth <= 800 || innerHeight <= 500;
