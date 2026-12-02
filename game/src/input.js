// NEON FREEWAY — keyboard and mouse: arrows or WASD to drive, Space for
// nitro, Enter to start or retry, P to pause, M to mute. The mouse steers
// while held down, and a click starts the race from the title screen.
export function createInput(canvas, onFirstGesture) {
  const keys = new Set();
  const input = {
    steer: 0,
    gas: false,
    brake: false,
    nitro: false,
    pointerSteer: null,
    startPressed: false,
    pausePressed: false,
    mutePressed: false,
    consumed: new Set(),
  };
  let gestured = false;

  function gesture() {
    if (!gestured) {
      gestured = true;
      onFirstGesture();
    }
  }

  function codeOf(event) {
    return event.code;
  }

  window.addEventListener('keydown', (event) => {
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(event.code)) event.preventDefault();
    if (event.repeat) return;
    keys.add(codeOf(event));
    gesture();
    if (event.code === 'Enter' || event.code === 'Space') input.startPressed = true;
    if (event.code === 'KeyP' || event.code === 'Escape') input.pausePressed = true;
    if (event.code === 'KeyM') input.mutePressed = true;
  });
  window.addEventListener('keyup', (event) => {
    keys.delete(codeOf(event));
  });
  window.addEventListener('blur', () => {
    keys.clear();
    input.pointerSteer = null;
  });

  canvas.addEventListener('pointerdown', (event) => {
    gesture();
    input.pointerSteer = (event.clientX / window.innerWidth) * 2 - 1;
    input.startPressed = true;
  });
  canvas.addEventListener('pointermove', (event) => {
    if (input.pointerSteer === null) return;
    input.pointerSteer = (event.clientX / window.innerWidth) * 2 - 1;
  });
  const release = () => {
    input.pointerSteer = null;
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);

  /** Recompute the held state from the keys and the pointer, every frame. */
  input.poll = function poll() {
    const left = keys.has('ArrowLeft') || keys.has('KeyA');
    const right = keys.has('ArrowRight') || keys.has('KeyD');
    let steer = 0;
    if (left) steer -= 1;
    if (right) steer += 1;
    if (input.pointerSteer !== null) steer = Math.max(-1, Math.min(1, input.pointerSteer * 1.6));
    input.steer = steer;
    input.gas = keys.has('ArrowUp') || keys.has('KeyW') || input.pointerSteer !== null;
    input.brake = keys.has('ArrowDown') || keys.has('KeyS');
    input.nitro = keys.has('Space') || keys.has('ShiftLeft') || keys.has('ShiftRight');
  };

  /** Take a one-shot press (start / pause / mute), once per press. */
  input.take = function take(name) {
    if (input[name]) {
      input[name] = false;
      return true;
    }
    return false;
  };

  return input;
}
