// لوحة المفاتيح + عصا لمس + تدوير وتقريب الكاميرا.
export function createControls(canvas, joy, knob) {
  const c = { x: 0, y: 0, yaw: 0, pitch: 0.85, dist: 9, onAct: null };
  const keys = new Set();
  const typing = e => /INPUT|TEXTAREA|SELECT/.test(e.target.tagName);
  addEventListener('keydown', e => { if (typing(e)) return; keys.add(e.code); if (e.code === 'KeyE') c.onAct?.(); });
  addEventListener('keyup', e => keys.delete(e.code));
  addEventListener('blur', () => { keys.clear(); reset(); });
  let joyId = null, jx = 0, jy = 0;
  const reset = () => { joyId = null; jx = jy = 0; knob.style.transform = ''; };
  const move = e => {
    const r = joy.getBoundingClientRect(), R = r.width / 2;
    let x = e.clientX - r.left - R, y = e.clientY - r.top - R;
    const k = Math.min(1, R / (Math.hypot(x, y) || 1)); x *= k; y *= k;
    jx = x / R; jy = y / R; knob.style.transform = `translate(${x}px,${y}px)`;
  };
  joy.addEventListener('pointerdown', e => { joyId = e.pointerId; joy.setPointerCapture(joyId); move(e); });
  joy.addEventListener('pointermove', e => { if (e.pointerId === joyId) move(e); });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) joy.addEventListener(n, e => { if (e.pointerId === joyId) reset(); });
  const pts = new Map(); let pinch = 0;
  canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); pinch = 0; });
  canvas.addEventListener('pointermove', e => {
    const p = pts.get(e.pointerId); if (!p) return;
    if (pts.size === 1) {
      c.yaw -= (e.clientX - p[0]) * 0.006;
      c.pitch = Math.min(1.35, Math.max(0.3, c.pitch + (e.clientY - p[1]) * 0.004));
    }
    pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pts.size === 2) {
      const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (pinch) c.dist = Math.min(18, Math.max(4, c.dist * pinch / d));
      pinch = d;
    }
  });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(n, e => { pts.delete(e.pointerId); pinch = 0; });
  canvas.addEventListener('wheel', e => { e.preventDefault(); c.dist = Math.min(18, Math.max(4, c.dist + e.deltaY * 0.01)); }, { passive: false });
  c.read = () => {
    const k = n => keys.has(n) ? 1 : 0;
    let x = jx + k('KeyD') + k('ArrowRight') - k('KeyA') - k('ArrowLeft');
    let y = jy + k('KeyS') + k('ArrowDown') - k('KeyW') - k('ArrowUp');
    const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    c.x = x; c.y = y; return c;
  };
  return c;
}
