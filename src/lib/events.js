/**
 * The page and the 3D scenes never import each other; they talk through window events.
 *
 * hero:open                                        the loading screen opens
 * kitchen:progress | ready | intro-done | failed   loading of the hero scene
 * kitchen:focus | overview | tour | open-all      what the hero scene is showing
 * kitchen:go-*  | toggle-*                        requests from the page to the hero scene
 * cabinet:ready | progress                         the exploded cabinet, pulled apart by scroll
 * door:ready | set | view                         the sample door in the materials section
 */
export const emit = (name, detail) => dispatchEvent(new CustomEvent(name, { detail }));
export const on = (name, handler) => addEventListener(name, (event) => handler(event.detail));
