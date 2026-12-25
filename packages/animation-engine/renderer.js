// packages/animation-engine/renderer.js
// Lightweight, zero-GPU-required Canvas 2D Motion Graphics Rendering Engine.
// Supports Hindi/English typography, vector ornaments, image/video placeholders,
// keyframes, easing, entrance/exit animations, adaptive particle limits & interactive selection.

import { ease, lerp } from "./easing.js";

function seededRandom(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export class MotionRenderer {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.quality = options.quality || "balanced"; // high | balanced | low
    this.imageCache = new Map();
    this.videoCache = new Map();
    this.particleSeeds = new Map();
    this.showGuides = Boolean(options.showGuides);
    this.selectedLayerId = null;
    this.lastRenderTimeMs = 0;
  }

  setQuality(quality) {
    this.quality = quality;
  }

  clearCaches() {
    this.imageCache.clear();
    this.videoCache.forEach((v) => {
      try { v.pause(); } catch {}
    });
    this.videoCache.clear();
  }

  getQualityScale() {
    if (this.quality === "low") return 0.55;
    if (this.quality === "balanced") return 0.8;
    return 1.0;
  }

  getParticles(template) {
    const p = template.particles;
    if (!p || !p.enabled || !p.count) return [];
    const cap = this.quality === "low"
      ? Math.min(p.count, p.maxLowEndCount ?? 18)
      : this.quality === "balanced"
        ? Math.min(p.count, 55)
        : Math.min(p.count, 140);

    const key = `${template.id}:${p.type}:${p.count}:${cap}`;
    if (!this.particleSeeds.has(key)) {
      const rand = seededRandom((template.preview?.thumbnailSeed || 1337) + p.count * 31);
      const list = [];
      for (let i = 0; i < cap; i++) {
        list.push({
          x: rand(),
          y: rand(),
          vx: (rand() - 0.5) * 0.16,
          vy: (rand() * 0.35 + 0.12) * (p.type === "bubbles" || p.type === "hearts" ? -1 : 1),
          size: (0.45 + rand() * 0.9) * (p.size || 10),
          phase: rand() * Math.PI * 2,
          rotSpeed: (rand() - 0.5) * 3.2,
          alt: rand() > 0.45,
          sway: 0.015 + rand() * 0.04
        });
      }
      this.particleSeeds.set(key, list);
    }
    return this.particleSeeds.get(key);
  }

  getImage(src) {
    if (!src) return null;
    if (this.imageCache.has(src)) {
      const entry = this.imageCache.get(src);
      return entry.loaded ? entry.img : null;
    }
    const img = new Image();
    img.crossOrigin = "anonymous";
    const entry = { img, loaded: false };
    img.onload = () => { entry.loaded = true; };
    img.onerror = () => { entry.loaded = false; };
    img.src = src;
    this.imageCache.set(src, entry);
    return null;
  }

  getVideo(src, timeSec, playing) {
    if (!src) return null;
    let entry = this.videoCache.get(src);
    if (!entry) {
      const vid = document.createElement("video");
      vid.src = src;
      vid.muted = true;
      vid.loop = true;
      vid.playsInline = true;
      entry = { vid, ready: false };
      vid.addEventListener("loadeddata", () => { entry.ready = true; });
      this.videoCache.set(src, entry);
    }
    if (entry.ready && entry.vid.duration > 0) {
      const target = timeSec % entry.vid.duration;
      if (Math.abs(entry.vid.currentTime - target) > 0.15) {
        try { entry.vid.currentTime = target; } catch {}
      }
      if (playing && entry.vid.paused) entry.vid.play().catch(() => {});
      if (!playing && !entry.vid.paused) entry.vid.pause();
      return entry.vid;
    }
    return null;
  }

  computeLayerState(layer, timeMs, totalDurationMs) {
    const state = {
      x: layer.x ?? 0,
      y: layer.y ?? 0,
      width: layer.width ?? 120,
      height: layer.height ?? 120,
      rotation: layer.rotation ?? 0,
      scaleX: layer.scaleX ?? 1,
      scaleY: layer.scaleY ?? 1,
      opacity: layer.opacity ?? 1,
      textProgress: 1
    };

    // 1. Keyframe interpolation
    const kfs = Array.isArray(layer.keyframes) ? [...layer.keyframes].sort((a, b) => a.timeMs - b.timeMs) : [];
    if (kfs.length > 0) {
      if (timeMs <= kfs[0].timeMs) {
        this._applyKf(state, kfs[0]);
      } else if (timeMs >= kfs[kfs.length - 1].timeMs) {
        this._applyKf(state, kfs[kfs.length - 1]);
      } else {
        for (let i = 0; i < kfs.length - 1; i++) {
          const a = kfs[i];
          const b = kfs[i + 1];
          if (timeMs >= a.timeMs && timeMs <= b.timeMs) {
            const raw = (timeMs - a.timeMs) / Math.max(1, b.timeMs - a.timeMs);
            const t = ease(b.easing || a.easing || "easeInOutCubic", raw);
            ["x", "y", "scaleX", "scaleY", "rotation", "opacity"].forEach((prop) => {
              const av = a[prop] !== undefined ? a[prop] : state[prop];
              const bv = b[prop] !== undefined ? b[prop] : av;
              state[prop] = lerp(av, bv, t);
            });
            break;
          }
        }
      }
    }

    // 2. Entrance animation
    const ent = layer.entrance;
    if (ent && ent.type && ent.type !== "none") {
      const delay = ent.delayMs || 0;
      const dur = Math.max(120, ent.durationMs || 800);
      const localT = (timeMs - delay) / dur;
      if (localT <= 0) {
        state.opacity = 0;
        if (ent.type === "typewriter") state.textProgress = 0;
      } else if (localT < 1) {
        const p = ease(ent.easing || "easeOutCubic", localT);
        switch (ent.type) {
          case "fade": state.opacity *= p; break;
          case "slideUp": state.opacity *= Math.min(1, localT * 1.4); state.y += (1 - p) * 90; break;
          case "slideDown": state.opacity *= Math.min(1, localT * 1.4); state.y -= (1 - p) * 90; break;
          case "slideLeft": state.opacity *= Math.min(1, localT * 1.4); state.x += (1 - p) * 120; break;
          case "slideRight": state.opacity *= Math.min(1, localT * 1.4); state.x -= (1 - p) * 120; break;
          case "zoomIn": state.opacity *= p; state.scaleX *= lerp(0.25, 1, p); state.scaleY *= lerp(0.25, 1, p); break;
          case "zoomOut": state.opacity *= p; state.scaleX *= lerp(1.5, 1, p); state.scaleY *= lerp(1.5, 1, p); break;
          case "popIn": {
            const b = ease("easeOutBack", localT);
            state.opacity *= Math.min(1, localT * 2);
            state.scaleX *= Math.max(0.05, b);
            state.scaleY *= Math.max(0.05, b);
            break;
          }
          case "rotateIn":
            state.opacity *= p;
            state.rotation += (1 - p) * -45;
            state.scaleX *= lerp(0.5, 1, p);
            state.scaleY *= lerp(0.5, 1, p);
            break;
          case "flipX": state.opacity *= p; state.scaleX *= Math.max(0.05, p); break;
          case "flipY": state.opacity *= p; state.scaleY *= Math.max(0.05, p); break;
          case "typewriter": state.textProgress = localT; state.opacity *= Math.min(1, localT * 4); break;
          case "riseBounce": {
            const b = ease("easeOutBack", localT);
            state.y += (1 - b) * 70;
            state.opacity *= Math.min(1, localT * 2);
            break;
          }
          case "curtainReveal":
            state.scaleX *= Math.max(0.02, p);
            state.opacity *= Math.min(1, localT * 2.2);
            break;
          case "swingIn":
            state.rotation += Math.sin((1 - localT) * Math.PI * 2.5) * (1 - localT) * 18;
            state.opacity *= Math.min(1, localT * 1.8);
            break;
          case "floatIn":
            state.y += (1 - p) * 35;
            state.opacity *= p;
            break;
          case "spinPop": {
            const b = ease("easeOutBack", localT);
            state.rotation += (1 - p) * 180;
            state.scaleX *= Math.max(0.05, b);
            state.scaleY *= Math.max(0.05, b);
            state.opacity *= Math.min(1, localT * 2);
            break;
          }
          case "sparkleIn":
            state.opacity *= p;
            state.scaleX *= lerp(0.85, 1, p);
            state.scaleY *= lerp(0.85, 1, p);
            break;
          default: state.opacity *= p;
        }
      }
    }

    // 3. Exit animation
    const ex = layer.exit;
    if (ex && ex.type && ex.type !== "none") {
      const dur = Math.max(120, ex.durationMs || 600);
      const start = totalDurationMs - dur;
      if (timeMs > start) {
        const localT = (timeMs - start) / dur;
        const p = ease(ex.easing || "easeInOutCubic", localT);
        switch (ex.type) {
          case "fade": state.opacity *= 1 - p; break;
          case "slideUp": state.y -= p * 70; state.opacity *= 1 - p; break;
          case "slideDown": state.y += p * 70; state.opacity *= 1 - p; break;
          case "slideLeft": state.x -= p * 100; state.opacity *= 1 - p; break;
          case "slideRight": state.x += p * 100; state.opacity *= 1 - p; break;
          case "zoomOut": state.scaleX *= lerp(1, 0.3, p); state.scaleY *= lerp(1, 0.3, p); state.opacity *= 1 - p; break;
          case "rotateOut": state.rotation += p * 40; state.opacity *= 1 - p; break;
          default: state.opacity *= 1 - p;
        }
      }
    }

    // 4. Subtle alive breathing/ambient float when idle
    if (layer.ambient === "float") {
      state.y += Math.sin(timeMs * 0.0022 + (layer.x || 0) * 0.01) * 8;
    } else if (layer.ambient === "pulse") {
      const s = 1 + Math.sin(timeMs * 0.004) * 0.04;
      state.scaleX *= s;
      state.scaleY *= s;
    } else if (layer.ambient === "spin") {
      state.rotation += (timeMs * 0.018) % 360;
    } else if (layer.ambient === "sway") {
      state.rotation += Math.sin(timeMs * 0.002) * 4.5;
    }

    return state;
  }

  _applyKf(state, kf) {
    ["x", "y", "scaleX", "scaleY", "rotation", "opacity"].forEach((prop) => {
      if (kf[prop] !== undefined) state[prop] = kf[prop];
    });
  }

  render(template, timeMs, options = {}) {
    if (!template || !this.ctx) return;
    const t0 = performance.now();
    const w = template.dimensions?.width || 1280;
    const h = template.dimensions?.height || 720;
    const scale = options.forceScale || this.getQualityScale();
    const targetW = Math.round(w * scale);
    const targetH = Math.round(h * scale);

    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }

    const ctx = this.ctx;
    ctx.save();
    ctx.scale(scale, scale);

    const dur = Math.max(1000, template.durationMs || 8000);
    const t = template.loop !== false ? ((timeMs % dur) + dur) % dur : Math.max(0, Math.min(dur, timeMs));

    // 1. Background
    this.drawBackground(ctx, template.background, w, h, t);

    // 2. Particles (back layer if configured)
    if (template.particles?.enabled && template.particles.layer === "back") {
      this.drawParticles(ctx, template, w, h, t);
    }

    // 3. Layers
    const layers = Array.isArray(template.layers) ? template.layers : [];
    const hitBoxes = [];
    for (const layer of layers) {
      if (layer.visible === false) continue;
      const st = this.computeLayerState(layer, t, dur);
      if (st.opacity <= 0.005) continue;

      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, st.opacity));
      ctx.translate(st.x, st.y);
      ctx.rotate((st.rotation * Math.PI) / 180);
      ctx.scale(st.scaleX, st.scaleY);

      switch (layer.type) {
        case "shape": this.drawShape(ctx, layer, st, t); break;
        case "ornament": this.drawOrnament(ctx, layer, st, t); break;
        case "image": this.drawImageLayer(ctx, layer, st, t); break;
        case "video": this.drawVideoLayer(ctx, layer, st, t, options.playing); break;
        case "text": this.drawTextLayer(ctx, layer, st, t); break;
      }
      ctx.restore();

      hitBoxes.push({ id: layer.id, x: st.x, y: st.y, width: st.width * st.scaleX, height: st.height * st.scaleY, rotation: st.rotation, locked: layer.locked });
    }

    // 4. Particles (front layer default)
    if (template.particles?.enabled && template.particles.layer !== "back") {
      this.drawParticles(ctx, template, w, h, t);
    }

    // 5. Editor Guides / Selection Handle
    if (this.showGuides && this.selectedLayerId) {
      const sel = hitBoxes.find((b) => b.id === this.selectedLayerId);
      if (sel) this.drawSelectionBox(ctx, sel);
    }

    ctx.restore();
    this.lastRenderTimeMs = performance.now() - t0;
    return hitBoxes;
  }

  drawBackground(ctx, bg, w, h, t) {
    if (!bg) {
      ctx.fillStyle = "#111827";
      ctx.fillRect(0, 0, w, h);
      return;
    }
    const colors = bg.colors && bg.colors.length ? bg.colors : ["#1e1b4b", "#0f172a"];
    if (bg.type === "solid" || colors.length === 1) {
      ctx.fillStyle = colors[0];
      ctx.fillRect(0, 0, w, h);
    } else if (bg.type === "radial") {
      const pulse = 1 + Math.sin(t * 0.0014) * 0.08;
      const r = Math.max(w, h) * 0.72 * pulse;
      const grad = ctx.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, r);
      colors.forEach((c, i) => grad.addColorStop(i / Math.max(1, colors.length - 1), c));
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    } else {
      const rad = ((bg.angle ?? 135) * Math.PI) / 180;
      const dx = Math.cos(rad) * w * 0.6;
      const dy = Math.sin(rad) * h * 0.6;
      const grad = ctx.createLinearGradient(w / 2 - dx, h / 2 - dy, w / 2 + dx, h / 2 + dy);
      colors.forEach((c, i) => grad.addColorStop(i / Math.max(1, colors.length - 1), c));
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    }

    // Subtle animated background motif
    const motif = bg.motif;
    if (motif && motif !== "none") {
      ctx.save();
      ctx.globalAlpha = bg.motifOpacity ?? 0.14;
      ctx.strokeStyle = bg.motifColor || "#ffffff";
      ctx.fillStyle = bg.motifColor || "#ffffff";

      if (motif === "mandala") {
        ctx.translate(w / 2, h / 2);
        ctx.rotate(t * 0.00018);
        const rMax = Math.min(w, h) * 0.48;
        for (let ring = 1; ring <= 3; ring++) {
          const r = (rMax * ring) / 3;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(0, 0, r, 0, Math.PI * 2);
          ctx.stroke();
          const petals = 12 * ring;
          for (let i = 0; i < petals; i++) {
            const ang = (i / petals) * Math.PI * 2;
            ctx.beginPath();
            ctx.ellipse(Math.cos(ang) * r, Math.sin(ang) * r, 14, 5, ang, 0, Math.PI * 2);
            ctx.stroke();
          }
        }
      } else if (motif === "sunburst") {
        ctx.translate(w / 2, h / 2);
        ctx.rotate(t * 0.00022);
        const rays = 16;
        const r = Math.max(w, h);
        for (let i = 0; i < rays; i++) {
          const a0 = (i / rays) * Math.PI * 2;
          const a1 = a0 + Math.PI / (rays * 1.4);
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.arc(0, 0, r, a0, a1);
          ctx.closePath();
          ctx.fill();
        }
      } else if (motif === "grid") {
        const step = 64;
        const off = (t * 0.025) % step;
        ctx.lineWidth = 1;
        for (let x = off; x < w; x += step) {
          ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
        }
        for (let y = off; y < h; y += step) {
          ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
        }
      } else if (motif === "waves") {
        ctx.lineWidth = 2.5;
        for (let row = 0; row < 5; row++) {
          ctx.beginPath();
          const baseY = h * (0.2 + row * 0.16);
          for (let x = 0; x <= w; x += 24) {
            const y = baseY + Math.sin(x * 0.01 + t * 0.002 + row) * 24;
            if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
      } else if (motif === "bokeh") {
        const rand = seededRandom(77);
        for (let i = 0; i < 12; i++) {
          const cx = rand() * w + Math.sin(t * 0.0008 + i) * 30;
          const cy = rand() * h + Math.cos(t * 0.0006 + i) * 24;
          const rr = 38 + rand() * 88;
          ctx.beginPath();
          ctx.arc(cx, cy, rr, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (motif === "halftone") {
        const step = 42;
        for (let x = step / 2; x < w; x += step) {
          for (let y = step / 2; y < h; y += step) {
            const dist = Math.hypot(x - w / 2, y - h / 2) / Math.max(w, h);
            const r = Math.max(1.5, (1 - dist * 1.4) * 7 + Math.sin(t * 0.003 + dist * 6) * 1.5);
            ctx.beginPath();
            ctx.arc(x, y, r, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      } else if (motif === "diamonds") {
        const step = 76;
        ctx.lineWidth = 1.5;
        for (let x = 0; x < w + step; x += step) {
          for (let y = 0; y < h + step; y += step) {
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(Math.PI / 4);
            ctx.strokeRect(-14, -14, 28, 28);
            ctx.restore();
          }
        }
      }
      ctx.restore();
    }
  }

  drawParticles(ctx, template, w, h, t) {
    const p = template.particles;
    const list = this.getParticles(template);
    const sec = t / 1000;
    const speed = p.speed || 1;
    const baseOp = p.opacity ?? 0.85;

    ctx.save();
    for (const pt of list) {
      const px = (((pt.x + pt.vx * sec * speed + Math.sin(sec * 1.8 + pt.phase) * pt.sway) % 1) + 1) % 1 * w;
      const py = (((pt.y + pt.vy * sec * speed) % 1) + 1) % 1 * h;
      const col = pt.alt ? (p.secondaryColor || p.color || "#fde68a") : (p.color || "#f59e0b");
      const twinkle = 0.55 + 0.45 * Math.sin(sec * 4 + pt.phase);

      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(pt.phase + sec * pt.rotSpeed);
      ctx.globalAlpha = baseOp * (p.type === "sparkles" || p.type === "stars" || p.type === "golden_dust" ? twinkle : 1);
      ctx.fillStyle = col;
      ctx.strokeStyle = col;

      switch (p.type) {
        case "confetti":
        case "ribbons":
          ctx.fillRect(-pt.size * 0.6, -pt.size * 0.25, pt.size * 1.2, pt.size * 0.5);
          break;
        case "golden_dust":
        case "bokeh":
          ctx.beginPath();
          ctx.arc(0, 0, pt.size * 0.42, 0, Math.PI * 2);
          ctx.fill();
          break;
        case "bubbles":
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(0, 0, pt.size * 0.6, 0, Math.PI * 2);
          ctx.stroke();
          break;
        case "rose_petals":
        case "marigold":
          ctx.beginPath();
          ctx.ellipse(0, 0, pt.size * 0.68, pt.size * 0.34, 0, 0, Math.PI * 2);
          ctx.fill();
          break;
        case "leaves":
          ctx.beginPath();
          ctx.moveTo(0, -pt.size * 0.7);
          ctx.quadraticCurveTo(pt.size * 0.7, 0, 0, pt.size * 0.7);
          ctx.quadraticCurveTo(-pt.size * 0.7, 0, 0, -pt.size * 0.7);
          ctx.fill();
          break;
        case "hearts":
          this._pathHeart(ctx, pt.size * 0.65);
          ctx.fill();
          break;
        case "diamonds":
          ctx.beginPath();
          ctx.moveTo(0, -pt.size * 0.6);
          ctx.lineTo(pt.size * 0.45, 0);
          ctx.lineTo(0, pt.size * 0.6);
          ctx.lineTo(-pt.size * 0.45, 0);
          ctx.closePath();
          ctx.fill();
          break;
        case "sparkles":
        case "stars":
          this._pathStar(ctx, 4, pt.size * 0.72, pt.size * 0.24);
          ctx.fill();
          break;
        default:
          ctx.beginPath(); ctx.arc(0, 0, pt.size * 0.35, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  drawShape(ctx, layer, st) {
    const w = st.width;
    const h = st.height;
    const type = layer.shapeType || "rounded_rect";
    ctx.beginPath();
    switch (type) {
      case "circle":
      case "ellipse":
        ctx.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2);
        break;
      case "ring":
        ctx.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2);
        break;
      case "diamond":
        ctx.moveTo(0, -h / 2); ctx.lineTo(w / 2, 0); ctx.lineTo(0, h / 2); ctx.lineTo(-w / 2, 0); ctx.closePath();
        break;
      case "heart":
        this._pathHeart(ctx, Math.min(w, h) * 0.5);
        break;
      case "star":
        this._pathStar(ctx, layer.points || 5, Math.min(w, h) * 0.5, Math.min(w, h) * 0.22);
        break;
      case "triangle":
        ctx.moveTo(0, -h / 2); ctx.lineTo(w / 2, h / 2); ctx.lineTo(-w / 2, h / 2); ctx.closePath();
        break;
      case "arch":
        ctx.moveTo(-w / 2, h / 2);
        ctx.lineTo(-w / 2, -h * 0.1);
        ctx.arc(0, -h * 0.1, w / 2, Math.PI, 0, false);
        ctx.lineTo(w / 2, h / 2);
        ctx.closePath();
        break;
      case "line":
        ctx.moveTo(-w / 2, 0); ctx.lineTo(w / 2, 0);
        break;
      case "pill":
        this._pathRoundRect(ctx, -w / 2, -h / 2, w, h, Math.min(w, h) / 2);
        break;
      case "polaroid_frame":
        this._pathRoundRect(ctx, -w / 2, -h / 2, w, h, 8);
        break;
      default:
        this._pathRoundRect(ctx, -w / 2, -h / 2, w, h, layer.radius ?? 16);
    }

    if (layer.shadow) {
      ctx.shadowColor = layer.shadow.color || "rgba(0,0,0,0.4)";
      ctx.shadowBlur = layer.shadow.blur ?? 20;
      ctx.shadowOffsetY = layer.shadow.offsetY ?? 8;
    }

    if (layer.fill && layer.fill !== "none" && type !== "ring" && type !== "line") {
      ctx.fillStyle = layer.fill;
      ctx.fill();
    }
    ctx.shadowBlur = 0;
    if (layer.stroke) {
      ctx.strokeStyle = layer.stroke;
      ctx.lineWidth = layer.strokeWidth || 3;
      ctx.stroke();
    }
  }

  drawOrnament(ctx, layer, st, t) {
    const w = st.width;
    const h = st.height;
    const col = layer.color || "#f5c451";
    const sec = layer.secondaryColor || "#ffffff";
    const type = layer.ornamentType || "royal_mandala";

    ctx.save();
    ctx.strokeStyle = col;
    ctx.fillStyle = col;
    ctx.lineWidth = layer.strokeWidth || 3;

    if (type === "royal_mandala") {
      const r = Math.min(w, h) * 0.45;
      ctx.rotate((t * 0.0003) % (Math.PI * 2));
      ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2); ctx.stroke();
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        ctx.beginPath();
        ctx.ellipse(Math.cos(a) * r * 0.52, Math.sin(a) * r * 0.52, r * 0.24, r * 0.08, a, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(Math.cos(a) * r * 0.86, Math.sin(a) * r * 0.86, r * 0.04, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (type === "wedding_frame") {
      ctx.strokeRect(-w / 2, -h / 2, w, h);
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-w / 2 + 12, -h / 2 + 12, w - 24, h - 24);
      const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
      corners.forEach(([sx, sy]) => {
        ctx.save();
        ctx.translate((sx * w) / 2, (sy * h) / 2);
        ctx.beginPath();
        ctx.arc(0, 0, 14, 0, Math.PI * 2);
        ctx.fillStyle = col;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(-sx * 24, -sy * 24, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });
    } else if (type === "floral_corner") {
      const r = Math.min(w, h) * 0.28;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        ctx.fillStyle = i % 2 === 0 ? col : sec;
        ctx.beginPath();
        ctx.ellipse(Math.cos(a) * r, Math.sin(a) * r, r * 0.72, r * 0.34, a, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = "#fde68a";
      ctx.beginPath(); ctx.arc(0, 0, r * 0.32, 0, Math.PI * 2); ctx.fill();
    } else if (type === "lotus") {
      const r = Math.min(w, h) * 0.44;
      [-0.85, -0.45, 0, 0.45, 0.85].forEach((ang, i) => {
        ctx.save();
        ctx.rotate(ang);
        ctx.fillStyle = i === 2 ? sec : col;
        ctx.beginPath();
        ctx.moveTo(0, r * 0.35);
        ctx.quadraticCurveTo(r * 0.28, -r * 0.1, 0, -r * 0.85);
        ctx.quadraticCurveTo(-r * 0.28, -r * 0.1, 0, r * 0.35);
        ctx.fill();
        ctx.restore();
      });
    } else if (type === "diya") {
      // Decorative festive lamp
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(-w * 0.4, 0);
      ctx.quadraticCurveTo(0, h * 0.52, w * 0.4, 0);
      ctx.closePath();
      ctx.fill();
      const flicker = 1 + Math.sin(t * 0.015) * 0.12;
      ctx.fillStyle = "#fef08a";
      ctx.beginPath();
      ctx.moveTo(0, -h * 0.05);
      ctx.quadraticCurveTo(w * 0.14 * flicker, -h * 0.3, 0, -h * 0.5 * flicker);
      ctx.quadraticCurveTo(-w * 0.14 * flicker, -h * 0.3, 0, -h * 0.05);
      ctx.fill();
    } else if (type === "balloon") {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.ellipse(0, -h * 0.1, w * 0.36, h * 0.38, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.3)";
      ctx.beginPath();
      ctx.ellipse(-w * 0.12, -h * 0.24, w * 0.08, h * 0.14, -0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = sec;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, h * 0.28);
      ctx.quadraticCurveTo(Math.sin(t * 0.004) * 12, h * 0.42, 0, h * 0.54);
      ctx.stroke();
    } else if (type === "diamond_ring") {
      ctx.strokeStyle = col;
      ctx.lineWidth = Math.max(6, w * 0.065);
      ctx.beginPath();
      ctx.arc(0, h * 0.1, Math.min(w, h) * 0.28, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = "#e0f2fe";
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -h * 0.42);
      ctx.lineTo(w * 0.18, -h * 0.24);
      ctx.lineTo(0, -h * 0.1);
      ctx.lineTo(-w * 0.18, -h * 0.24);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
    } else if (type === "banner_ribbon") {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(-w / 2, -h / 2);
      ctx.lineTo(w / 2, -h / 2);
      ctx.lineTo(w / 2 - 28, 0);
      ctx.lineTo(w / 2, h / 2);
      ctx.lineTo(-w / 2, h / 2);
      ctx.lineTo(-w / 2 + 28, 0);
      ctx.closePath();
      ctx.fill();
    } else if (type === "compass") {
      const r = Math.min(w, h) * 0.42;
      ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
      ctx.rotate(Math.sin(t * 0.0012) * 0.35);
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.moveTo(0, -r * 0.85); ctx.lineTo(r * 0.16, 0); ctx.lineTo(-r * 0.16, 0); ctx.closePath(); ctx.fill();
      ctx.fillStyle = sec;
      ctx.beginPath(); ctx.moveTo(0, r * 0.85); ctx.lineTo(r * 0.16, 0); ctx.lineTo(-r * 0.16, 0); ctx.closePath(); ctx.fill();
    } else if (type === "mountain") {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(-w / 2, h / 2); ctx.lineTo(-w * 0.14, -h * 0.4); ctx.lineTo(w * 0.18, h / 2); ctx.closePath(); ctx.fill();
      ctx.fillStyle = sec;
      ctx.beginPath();
      ctx.moveTo(-w * 0.05, h / 2); ctx.lineTo(w * 0.25, -h * 0.2); ctx.lineTo(w / 2, h / 2); ctx.closePath(); ctx.fill();
    } else if (type === "crown") {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(-w * 0.42, h * 0.32);
      ctx.lineTo(-w * 0.48, -h * 0.25);
      ctx.lineTo(-w * 0.18, 0);
      ctx.lineTo(0, -h * 0.38);
      ctx.lineTo(w * 0.18, 0);
      ctx.lineTo(w * 0.48, -h * 0.25);
      ctx.lineTo(w * 0.42, h * 0.32);
      ctx.closePath();
      ctx.fill();
    } else if (type === "garland") {
      ctx.strokeStyle = col;
      ctx.lineWidth = 3;
      const flags = 7;
      for (let i = 0; i < flags; i++) {
        const fx = -w / 2 + (w / flags) * (i + 0.5);
        const drop = Math.sin((i / (flags - 1)) * Math.PI) * (h * 0.35);
        ctx.fillStyle = i % 2 === 0 ? col : sec;
        ctx.beginPath();
        ctx.moveTo(fx - w / (flags * 2.2), -h * 0.3 + drop);
        ctx.lineTo(fx + w / (flags * 2.2), -h * 0.3 + drop);
        ctx.lineTo(fx, h * 0.28 + drop);
        ctx.closePath();
        ctx.fill();
      }
    } else if (type === "film_strip") {
      ctx.fillStyle = col;
      ctx.fillRect(-w / 2, -h / 2, w, h);
      ctx.fillStyle = sec;
      const holes = Math.max(4, Math.floor(w / 60));
      for (let i = 0; i < holes; i++) {
        const hx = -w / 2 + 16 + i * ((w - 32) / Math.max(1, holes - 1));
        ctx.fillRect(hx - 10, -h / 2 + 8, 20, 12);
        ctx.fillRect(hx - 10, h / 2 - 20, 20, 12);
      }
    } else if (type === "starburst") {
      this._pathStar(ctx, 12, Math.min(w, h) * 0.5, Math.min(w, h) * 0.28);
      ctx.fillStyle = col;
      ctx.fill();
    } else if (type === "neon_frame") {
      ctx.shadowColor = col;
      ctx.shadowBlur = 24;
      ctx.strokeStyle = col;
      ctx.lineWidth = 4;
      this._pathRoundRect(ctx, -w / 2, -h / 2, w, h, 24);
      ctx.stroke();
      ctx.strokeStyle = sec;
      ctx.lineWidth = 1.5;
      this._pathRoundRect(ctx, -w / 2 + 10, -h / 2 + 10, w - 20, h - 20, 18);
      ctx.stroke();
    } else {
      this._pathStar(ctx, 8, Math.min(w, h) * 0.45, Math.min(w, h) * 0.22);
      ctx.fillStyle = col;
      ctx.fill();
    }
    ctx.restore();
  }

  drawImageLayer(ctx, layer, st) {
    const w = st.width;
    const h = st.height;
    const img = this.getImage(layer.src);

    ctx.save();
    this._applyClipMask(ctx, layer.mask || "rounded", w, h, layer.radius ?? 18);
    ctx.clip();

    if (img) {
      // Cover-fit user image preserving aspect ratio
      const iw = img.naturalWidth || w;
      const ih = img.naturalHeight || h;
      const scale = Math.max(w / iw, h / ih);
      const dw = iw * scale;
      const dh = ih * scale;
      ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
    } else {
      // Clean photo placeholder silhouette
      const grad = ctx.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
      grad.addColorStop(0, layer.placeholderBg || "rgba(255,255,255,0.16)");
      grad.addColorStop(1, "rgba(15,23,42,0.45)");
      ctx.fillStyle = grad;
      ctx.fillRect(-w / 2, -h / 2, w, h);

      ctx.strokeStyle = "rgba(255,255,255,0.5)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, -h * 0.08, Math.min(w, h) * 0.14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-w * 0.24, h * 0.24);
      ctx.lineTo(-w * 0.06, h * 0.05);
      ctx.lineTo(w * 0.08, h * 0.16);
      ctx.lineTo(w * 0.24, -h * 0.02);
      ctx.lineTo(w * 0.34, h * 0.24);
      ctx.stroke();

      ctx.fillStyle = "rgba(255,255,255,0.88)";
      const fs = Math.max(12, Math.min(24, Math.round(Math.min(w, h) * 0.09)));
      ctx.font = `600 ${fs}px "Noto Sans Devanagari", "Segoe UI", sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(layer.placeholderLabel || "Add Photo", 0, h * 0.34);
    }
    ctx.restore();

    if (layer.borderColor) {
      ctx.save();
      this._applyClipMask(ctx, layer.mask || "rounded", w, h, layer.radius ?? 18);
      ctx.strokeStyle = layer.borderColor;
      ctx.lineWidth = layer.borderWidth || 5;
      ctx.stroke();
      ctx.restore();
    }
  }

  drawVideoLayer(ctx, layer, st, t, playing) {
    const w = st.width;
    const h = st.height;
    const vid = this.getVideo(layer.src, t / 1000, playing);

    ctx.save();
    this._applyClipMask(ctx, layer.mask || "rounded", w, h, layer.radius ?? 16);
    ctx.clip();
    if (vid) {
      ctx.drawImage(vid, -w / 2, -h / 2, w, h);
    } else {
      ctx.fillStyle = "rgba(15,23,42,0.72)";
      ctx.fillRect(-w / 2, -h / 2, w, h);
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      ctx.beginPath();
      ctx.moveTo(-18, -22); ctx.lineTo(24, 0); ctx.lineTo(-18, 22); ctx.closePath(); ctx.fill();
      ctx.font = '600 16px "Segoe UI", sans-serif';
      ctx.textAlign = "center";
      ctx.fillText(layer.placeholderLabel || "Optional Video Clip", 0, 44);
    }
    ctx.restore();
  }

  drawTextLayer(ctx, layer, st) {
    const fullText = String(layer.text ?? "");
    const visibleLen = st.textProgress < 1 ? Math.max(0, Math.floor(fullText.length * st.textProgress)) : fullText.length;
    const text = fullText.slice(0, visibleLen);
    if (!text) return;

    const fontSize = layer.fontSize || 42;
    const fontWeight = layer.fontWeight || 700;
    const fontFamily = layer.fontFamily || '"Noto Sans Devanagari", "Segoe UI", system-ui, sans-serif';
    const lineHeight = fontSize * (layer.lineHeight || 1.25);

    ctx.font = `${fontWeight} ${fontSize}px ${fontFamily}`;
    ctx.textBaseline = "middle";
    ctx.textAlign = layer.align || "center";

    // Optional background pill
    if (layer.bgFill) {
      ctx.fillStyle = layer.bgFill;
      this._pathRoundRect(ctx, -st.width / 2, -st.height / 2, st.width, st.height, layer.bgRadius ?? 14);
      ctx.fill();
    }

    const lines = text.split("\n");
    const totalH = (lines.length - 1) * lineHeight;
    const anchorX = layer.align === "left" ? -st.width / 2 + 16 : layer.align === "right" ? st.width / 2 - 16 : 0;

    if (layer.shadow) {
      ctx.shadowColor = layer.shadow.color || "rgba(0,0,0,0.55)";
      ctx.shadowBlur = layer.shadow.blur ?? 12;
      ctx.shadowOffsetX = layer.shadow.offsetX ?? 0;
      ctx.shadowOffsetY = layer.shadow.offsetY ?? 4;
    }

    lines.forEach((line, idx) => {
      const ly = idx * lineHeight - totalH / 2;
      if (layer.stroke) {
        ctx.strokeStyle = layer.stroke;
        ctx.lineWidth = layer.strokeWidth || 4;
        ctx.strokeText(line, anchorX, ly, st.width);
      }
      ctx.fillStyle = layer.color || "#ffffff";
      ctx.fillText(line, anchorX, ly, st.width);
    });
  }

  drawSelectionBox(ctx, sel) {
    ctx.save();
    ctx.translate(sel.x, sel.y);
    ctx.rotate((sel.rotation * Math.PI) / 180);
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 6]);
    ctx.strokeRect(-sel.width / 2 - 6, -sel.height / 2 - 6, sel.width + 12, sel.height + 12);
    ctx.setLineDash([]);
    // Corner handles
    const pts = [
      [-sel.width / 2 - 6, -sel.height / 2 - 6],
      [sel.width / 2 + 6, -sel.height / 2 - 6],
      [sel.width / 2 + 6, sel.height / 2 + 6],
      [-sel.width / 2 - 6, sel.height / 2 + 6]
    ];
    ctx.fillStyle = "#ffffff";
    ctx.strokeStyle = "#0284c7";
    ctx.lineWidth = 2.5;
    pts.forEach(([px, py]) => {
      ctx.beginPath();
      ctx.arc(px, py, 7, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
    });
    ctx.restore();
  }

  _applyClipMask(ctx, mask, w, h, radius) {
    ctx.beginPath();
    if (mask === "circle") {
      ctx.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2);
    } else if (mask === "heart") {
      this._pathHeart(ctx, Math.min(w, h) * 0.5);
    } else if (mask === "diamond") {
      ctx.moveTo(0, -h / 2); ctx.lineTo(w / 2, 0); ctx.lineTo(0, h / 2); ctx.lineTo(-w / 2, 0); ctx.closePath();
    } else if (mask === "arch") {
      ctx.moveTo(-w / 2, h / 2);
      ctx.lineTo(-w / 2, -h * 0.12);
      ctx.arc(0, -h * 0.12, w / 2, Math.PI, 0, false);
      ctx.lineTo(w / 2, h / 2);
      ctx.closePath();
    } else if (mask === "rect") {
      ctx.rect(-w / 2, -h / 2, w, h);
    } else {
      this._pathRoundRect(ctx, -w / 2, -h / 2, w, h, radius);
    }
  }

  _pathRoundRect(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }

  _pathHeart(ctx, s) {
    ctx.beginPath();
    ctx.moveTo(0, s * 0.35);
    ctx.bezierCurveTo(s * 0.9, -s * 0.25, s * 0.95, -s * 0.95, 0, -s * 0.35);
    ctx.bezierCurveTo(-s * 0.95, -s * 0.95, -s * 0.9, -s * 0.25, 0, s * 0.35);
    ctx.closePath();
  }

  _pathStar(ctx, points, outerR, innerR) {
    ctx.beginPath();
    for (let i = 0; i < points * 2; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const a = (i * Math.PI) / points - Math.PI / 2;
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
  }
}
