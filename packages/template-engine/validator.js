// packages/template-engine/validator.js
// Strict declarative template validator & sanitizer (zero eval / arbitrary code).

export const ALLOWED_CATEGORIES = new Set(["birthday", "wedding", "anniversary", "picnic"]);
export const ALLOWED_ASPECT_RATIOS = {
  "16:9": { width: 1280, height: 720, label: "16:9 Landscape" },
  "9:16": { width: 720, height: 1280, label: "9:16 Portrait" },
  "1:1": { width: 1080, height: 1080, label: "1:1 Square" },
  "4:5": { width: 864, height: 1080, label: "4:5 Social Media" }
};
export const ALLOWED_LAYER_TYPES = new Set(["text", "image", "video", "shape", "ornament"]);
export const ALLOWED_PARTICLE_TYPES = new Set([
  "confetti", "golden_dust", "rose_petals", "hearts", "sparkles",
  "bubbles", "stars", "leaves", "marigold", "bokeh", "ribbons", "diamonds"
]);
export const ALLOWED_ENTRANCES = new Set([
  "none", "fade", "slideUp", "slideDown", "slideLeft", "slideRight",
  "zoomIn", "zoomOut", "popIn", "rotateIn", "flipX", "flipY",
  "typewriter", "riseBounce", "curtainReveal", "swingIn", "floatIn", "spinPop", "sparkleIn"
]);
export const ALLOWED_EXITS = new Set([
  "none", "fade", "slideUp", "slideDown", "slideLeft", "slideRight", "zoomOut", "rotateOut"
]);
export const ALLOWED_EASINGS = new Set([
  "linear", "easeInQuad", "easeOutQuad", "easeInOutQuad",
  "easeOutCubic", "easeInOutCubic", "easeOutQuart",
  "easeInOutSine", "easeOutBack", "easeOutElastic", "spring"
]);
export const ALLOWED_STATUSES = new Set(["draft", "pending_review", "published", "rejected", "archived"]);

export function isSafeMediaUrl(url) {
  if (!url || typeof url !== "string") return true;
  const trimmed = url.trim().toLowerCase();
  if (trimmed.startsWith("javascript:") || trimmed.startsWith("vbscript:") || trimmed.startsWith("data:text/html")) {
    return false;
  }
  return (
    trimmed.startsWith("data:image/") ||
    trimmed.startsWith("data:video/") ||
    trimmed.startsWith("blob:") ||
    trimmed.startsWith("http://") ||
    trimmed.startsWith("https://") ||
    trimmed.startsWith("/") ||
    trimmed.startsWith("./") ||
    trimmed.startsWith("assets/")
  );
}

export function validateTemplate(tpl) {
  const errors = [];
  const warnings = [];

  if (!tpl || typeof tpl !== "object" || Array.isArray(tpl)) {
    return { valid: false, errors: ["Template must be a valid JSON object."], warnings };
  }
  if (tpl.schemaVersion !== "1.0.0") {
    errors.push(`Unsupported schemaVersion "${tpl.schemaVersion}". Expected "1.0.0".`);
  }
  if (!tpl.id || typeof tpl.id !== "string" || !/^[a-z0-9][a-z0-9-_]{2,90}$/.test(tpl.id)) {
    errors.push("Invalid or missing template id (must match ^[a-z0-9][a-z0-9-_]{2,90}$).");
  }
  if (!tpl.name || typeof tpl.name !== "object" || !tpl.name.en) {
    errors.push("Template name.en is required.");
  }
  if (!ALLOWED_CATEGORIES.has(tpl.category)) {
    errors.push(`Invalid category "${tpl.category}".`);
  }
  if (!ALLOWED_ASPECT_RATIOS[tpl.aspectRatio]) {
    errors.push(`Invalid aspectRatio "${tpl.aspectRatio}".`);
  }
  if (!tpl.dimensions || !Number.isFinite(tpl.dimensions.width) || !Number.isFinite(tpl.dimensions.height)) {
    errors.push("dimensions.width and dimensions.height must be valid numbers.");
  } else if (tpl.dimensions.width < 320 || tpl.dimensions.height < 320) {
    errors.push("Canvas dimensions must be at least 320x320.");
  }
  if (!Number.isFinite(tpl.durationMs) || tpl.durationMs < 1000 || tpl.durationMs > 60000) {
    errors.push("durationMs must be between 1000 and 60000.");
  }
  if (!tpl.background || !Array.isArray(tpl.background.colors) || tpl.background.colors.length === 0) {
    errors.push("background.colors must be a non-empty array.");
  }
  if (tpl.particles && tpl.particles.enabled && tpl.particles.type && !ALLOWED_PARTICLE_TYPES.has(tpl.particles.type)) {
    errors.push(`Invalid particles.type "${tpl.particles.type}".`);
  }
  if (!Array.isArray(tpl.layers) || tpl.layers.length === 0) {
    errors.push("Template must contain at least one layer.");
  } else {
    const ids = new Set();
    let editableTextCount = 0;
    tpl.layers.forEach((layer, idx) => {
      if (!layer || typeof layer !== "object") {
        errors.push(`layers[${idx}] must be an object.`);
        return;
      }
      if (!layer.id || typeof layer.id !== "string") {
        errors.push(`layers[${idx}].id is required.`);
      } else if (ids.has(layer.id)) {
        errors.push(`Duplicate layer id "${layer.id}".`);
      } else {
        ids.add(layer.id);
      }
      if (!ALLOWED_LAYER_TYPES.has(layer.type)) {
        errors.push(`layers[${idx}].type "${layer.type}" is not allowed.`);
      }
      if (layer.type === "text" && layer.editable !== false) editableTextCount++;
      if ((layer.type === "image" || layer.type === "video") && layer.src && !isSafeMediaUrl(layer.src)) {
        errors.push(`layers[${idx}].src contains an unsafe URL scheme.`);
      }
      if (layer.entrance && layer.entrance.type && !ALLOWED_ENTRANCES.has(layer.entrance.type)) {
        warnings.push(`Unknown entrance "${layer.entrance.type}" on layer "${layer.id}" — will fallback to fade.`);
      }
      if (layer.exit && layer.exit.type && !ALLOWED_EXITS.has(layer.exit.type)) {
        warnings.push(`Unknown exit "${layer.exit.type}" on layer "${layer.id}" — will fallback to none.`);
      }
      if (Array.isArray(layer.keyframes)) {
        layer.keyframes.forEach((kf, kIdx) => {
          if (!Number.isFinite(kf.timeMs) || kf.timeMs < 0) {
            errors.push(`layers[${idx}].keyframes[${kIdx}].timeMs must be >= 0.`);
          }
          if (kf.easing && !ALLOWED_EASINGS.has(kf.easing)) {
            warnings.push(`Unknown easing "${kf.easing}" on "${layer.id}".`);
          }
        });
      }
      if (typeof layer.text === "string" && /<script/i.test(layer.text)) {
        errors.push(`Unsafe script tag detected in text layer "${layer.id}".`);
      }
    });
    if (editableTextCount === 0) {
      warnings.push("Template has no editable text layers.");
    }
  }
  if (!tpl.metadata || !tpl.metadata.version) {
    errors.push("metadata.version is required.");
  }

  return { valid: errors.length === 0, errors, warnings };
}

export function cloneTemplate(tpl) {
  return JSON.parse(JSON.stringify(tpl));
}

export function computeAspectRatioUpdate(tpl, newRatio) {
  const spec = ALLOWED_ASPECT_RATIOS[newRatio];
  if (!spec) return tpl;
  const copy = cloneTemplate(tpl);
  const oldW = copy.dimensions.width || 1280;
  const oldH = copy.dimensions.height || 720;
  const sx = spec.width / oldW;
  const sy = spec.height / oldH;
  const uniform = Math.min(sx, sy);

  copy.aspectRatio = newRatio;
  copy.dimensions = { width: spec.width, height: spec.height };
  copy.layers = copy.layers.map((layer) => {
    const next = { ...layer };
    next.x = Math.round(layer.x * sx);
    next.y = Math.round(layer.y * sy);
    next.width = Math.max(16, Math.round(layer.width * uniform));
    next.height = Math.max(16, Math.round(layer.height * uniform));
    if (typeof layer.fontSize === "number") {
      next.fontSize = Math.max(12, Math.round(layer.fontSize * uniform));
    }
    if (Array.isArray(layer.keyframes)) {
      next.keyframes = layer.keyframes.map((kf) => ({
        ...kf,
        ...(kf.x !== undefined ? { x: Math.round(kf.x * sx) } : {}),
        ...(kf.y !== undefined ? { y: Math.round(kf.y * sy) } : {})
      }));
    }
    return next;
  });
  return copy;
}
