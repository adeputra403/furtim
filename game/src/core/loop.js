// STEP = 1/60 — fixed-timestep loop and keyboard + mouse input (event.code, AZERTY-safe)
export const STEP = 1 / 60;

export function makeInput(canvas) {
  const input = {
    keys: new Set(), mouse: { x: 0, y: 0, down: false },
    pressed: new Set(),
    axis() {
      let x = 0, y = 0;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) y -= 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) y += 1;
      const len = Math.hypot(x, y) || 1;
      return { x: x / len, y: y / len, moving: x !== 0 || y !== 0 };
    },
    get sneaking() { return this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'); },
    consume(code) { const hit = this.pressed.has(code); this.pressed.delete(code); return hit; },
  };
  window.addEventListener('keydown', e => {
    if (!e.repeat) input.pressed.add(e.code);
    input.keys.add(e.code);
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  });
  window.addEventListener('keyup', e => input.keys.delete(e.code));
  canvas.addEventListener('mousemove', e => {
    const r = canvas.getBoundingClientRect();
    input.mouse.x = (e.clientX - r.left) * (canvas.width / r.width);
    input.mouse.y = (e.clientY - r.top) * (canvas.height / r.height);
  });
  canvas.addEventListener('mousedown', () => { input.mouse.down = true; input.pressed.add('MouseThrow'); });
  window.addEventListener('mouseup', () => { input.mouse.down = false; });
  return input;
}

// Accumulator loop: simulation always advances in STEP slices, so a shot
// staged with advanceTime() matches what real play produces.
export function startLoop(stepFn, renderFn) {
  let acc = 0, last = performance.now();
  const frame = now => {
    acc += Math.min(0.25, (now - last) / 1000);
    last = now;
    while (acc >= STEP) { stepFn(STEP); acc -= STEP; }
    renderFn();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
