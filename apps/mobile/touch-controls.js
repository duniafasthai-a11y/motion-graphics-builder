// apps/mobile/touch-controls.js
// Reusable pinch-to-scale & two-finger rotate helper for mobile WebView / PWA canvas.

export function attachPinchRotate(canvas, onTransform) {
  const pointers = new Map();
  let lastDist = null;
  let lastAngle = null;

  canvas.addEventListener("pointerdown", (e) => {
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  });

  canvas.addEventListener("pointermove", (e) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size !== 2) {
      lastDist = null;
      lastAngle = null;
      return;
    }
    const [a, b] = [...pointers.values()];
    const dist = Math.hypot(b.x - a.x, b.y - a.y);
    const angle = Math.atan2(b.y - a.y, b.x - a.x) * (180 / Math.PI);
    if (lastDist !== null && lastAngle !== null && dist > 10) {
      onTransform({
        scaleFactor: dist / lastDist,
        deltaRotation: angle - lastAngle
      });
    }
    lastDist = dist;
    lastAngle = angle;
  });

  const clear = (e) => {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) {
      lastDist = null;
      lastAngle = null;
    }
  };
  canvas.addEventListener("pointerup", clear);
  canvas.addEventListener("pointercancel", clear);
}
