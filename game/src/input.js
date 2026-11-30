// Keyboard and mouse input. Held keys give a movement direction; one-shot presses
// (swing, build, eat, pause) are queued as bit flags and taken once by the loop, so a
// press between two frames is never lost and never counted twice. The mouse aims the
// forager: a click swings the axe toward the pointer.
export const ACTION_SWING = 1;
export const ACTION_FIRE = 2;
export const ACTION_BARRICADE = 4;
export const ACTION_EAT = 8;
export const ACTION_PAUSE = 16;
export const ACTION_CONFIRM = 32;

const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const SWING = new Set(['Space', 'KeyJ']);
const FIRE = new Set(['KeyC']);
const BARRICADE = new Set(['KeyV']);
const EAT = new Set(['KeyQ']);
const PAUSE = new Set(['KeyP', 'Escape']);
const CONFIRM = new Set(['Enter']);

export function createInput(canvas) {
  let left = false;
  let right = false;
  let up = false;
  let down = false;
  let actions = 0;
  let mouseX = 0;
  let mouseY = 0;
  let mouseSeen = false;

  window.addEventListener('keydown', (event) => {
    if (LEFT.has(event.code)) left = true;
    else if (RIGHT.has(event.code)) right = true;
    else if (UP.has(event.code)) up = true;
    else if (DOWN.has(event.code)) down = true;
    else if (SWING.has(event.code)) { if (!event.repeat) actions |= ACTION_SWING; }
    else if (FIRE.has(event.code)) { if (!event.repeat) actions |= ACTION_FIRE; }
    else if (BARRICADE.has(event.code)) { if (!event.repeat) actions |= ACTION_BARRICADE; }
    else if (EAT.has(event.code)) { if (!event.repeat) actions |= ACTION_EAT; }
    else if (PAUSE.has(event.code)) { if (!event.repeat) actions |= ACTION_PAUSE; }
    else if (CONFIRM.has(event.code)) { if (!event.repeat) actions |= ACTION_CONFIRM; }
    else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
    else if (UP.has(event.code)) up = false;
    else if (DOWN.has(event.code)) down = false;
  });
  window.addEventListener('blur', () => {
    left = false; right = false; up = false; down = false;
  });
  canvas.addEventListener('pointermove', (event) => {
    const rect = canvas.getBoundingClientRect();
    mouseX = event.clientX - rect.left;
    mouseY = event.clientY - rect.top;
    mouseSeen = true;
  });
  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    mouseX = event.clientX - rect.left;
    mouseY = event.clientY - rect.top;
    mouseSeen = true;
    actions |= ACTION_SWING;
  });

  return {
    /** Movement direction, -1/0/1 on each axis. */
    move() {
      return { x: (right ? 1 : 0) - (left ? 1 : 0), y: (down ? 1 : 0) - (up ? 1 : 0) };
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** Where the pointer is in canvas pixels, or null before the mouse moves. */
    pointer() {
      return mouseSeen ? { x: mouseX, y: mouseY } : null;
    },
  };
}
