// apps/website/js/pages/editor.js
// Full interactive Canvas 2D Motion Graphics Editor.

import { MotionRenderer } from "/packages/animation-engine/renderer.js";
import {
  ALLOWED_ASPECT_RATIOS, ALLOWED_EASINGS, ALLOWED_ENTRANCES, ALLOWED_EXITS,
  ALLOWED_PARTICLE_TYPES, cloneTemplate, computeAspectRatioUpdate
} from "/packages/template-engine/validator.js";
import { exportTemplateAsJson, exportTemplateAsZip } from "/packages/template-engine/packager.js";
import { HistoryStack } from "/packages/template-engine/history.js";
import { t } from "/packages/shared-ui/i18n.js";
import { API } from "../api.js";

const FONT_CHOICES = [
  { label: "Noto Sans Devanagari (Hindi + EN)", value: '"Noto Sans Devanagari", "Segoe UI", "Nirmala UI", sans-serif' },
  { label: "Segoe UI / Clean Sans", value: '"Segoe UI", "Noto Sans Devanagari", system-ui, sans-serif' },
  { label: "Georgia / Royal Serif", value: 'Georgia, "Noto Sans Devanagari", "Times New Roman", serif' },
  { label: "Nirmala UI (Windows Hindi)", value: '"Nirmala UI", "Noto Sans Devanagari", sans-serif' },
  { label: "Impact / Bold Display", value: 'Impact, "Segoe UI", sans-serif' }
];

export function mountEditor(container, initialTemplate, meta, ctx) {
  let tpl = cloneTemplate(initialTemplate);
  let projectId = meta.projectId || null;
  let projectTitle = meta.title || tpl.name?.en || "Untitled Project";
  let selectedId = tpl.layers[tpl.layers.length - 1]?.id || null;
  let playing = true;
  let currentTimeMs = 1800;
  let speed = 1;
  let quality = "balanced";
  let rafId = null;
  let lastTick = performance.now();
  let lastHitBoxes = [];
  let dragState = null;
  let autoSaveTimer = null;
  let history = new HistoryStack(tpl, 45);
  let renderer = null;

  container.innerHTML = `
    <div class="editor-shell">
      <div class="editor-toolbar">
        <div class="toolbar-group">
          <button class="btn btn-sm" id="ed-back">← ${t(ctx.lang, "nav_library")}</button>
          <input class="input" id="ed-title" style="width:190px;padding:5px 9px;" value="${esc(projectTitle)}" title="Project Title" />
          <select class="select" id="ed-aspect" style="width:130px;padding:5px 8px;">
            ${Object.entries(ALLOWED_ASPECT_RATIOS).map(([k, v]) => `<option value="${k}" ${tpl.aspectRatio === k ? "selected" : ""}>${v.label}</option>`).join("")}
          </select>
          <select class="select" id="ed-quality" style="width:105px;padding:5px 8px;" title="Adaptive Preview Quality">
            <option value="high">High</option>
            <option value="balanced" selected>Balanced</option>
            <option value="low">Low-End</option>
          </select>
        </div>
        <div class="toolbar-group">
          <button class="btn btn-sm" id="ed-undo" title="Ctrl+Z">↩ ${t(ctx.lang, "undo")}</button>
          <button class="btn btn-sm" id="ed-redo" title="Ctrl+Y">↪ ${t(ctx.lang, "redo")}</button>
          <button class="btn btn-sm" id="ed-fs">⛶ ${t(ctx.lang, "fullscreen")}</button>
          <button class="btn btn-sm" id="ed-save-tpl" title="Save to Saved Templates">★ Template</button>
          <button class="btn btn-sm" id="ed-submit-approval" title="Send to Admin Dashboard for approval">📨 Submit Approval</button>
          <button class="btn btn-sm btn-accent" id="ed-save">💾 ${t(ctx.lang, "save")}</button>
          <button class="btn btn-sm btn-success" id="ed-exp-png" title="Save rendered design image to Gallery / Downloads">📲 Save PNG</button>
          <button class="btn btn-sm" id="ed-share" title="Share design image directly (Gallery / WhatsApp / Instagram)">↗ Share</button>
          <button class="btn btn-sm" id="ed-exp-webm" title="Record animated WebM video of this design">🎬 Video</button>
          <button class="btn btn-sm" id="ed-exp-json">${t(ctx.lang, "export_json")}</button>
          <button class="btn btn-sm btn-primary" id="ed-exp-zip">${t(ctx.lang, "export_zip")}</button>
        </div>
      </div>

      <div class="editor-main">
        <aside class="editor-panel">
          <div class="panel-head">
            <span>${t(ctx.lang, "layers")}</span>
            <span style="display:flex;gap:4px;flex-wrap:wrap;">
              <button class="btn btn-xs" id="add-text">${t(ctx.lang, "add_text")}</button>
              <button class="btn btn-xs" id="add-shape">${t(ctx.lang, "add_shape")}</button>
              <button class="btn btn-xs" id="add-image">${t(ctx.lang, "add_photo")}</button>
              <button class="btn btn-xs" id="add-video">${t(ctx.lang, "add_video")}</button>
            </span>
          </div>
          <div class="layer-list" id="ed-layers"></div>
        </aside>

        <section class="editor-canvas-wrap" id="ed-canvas-wrap">
          <canvas id="ed-canvas"></canvas>
          <div class="perf-pill" id="ed-perf">Canvas 2D • Ready</div>
        </section>

        <aside class="editor-panel right" id="ed-props"></aside>
      </div>

      <footer class="editor-timeline">
        <div class="tl-controls">
          <button class="btn btn-xs btn-primary" id="tl-play">⏸ Pause</button>
          <span id="tl-time" style="font-variant-numeric:tabular-nums;min-width:96px;">0.0s / ${(tpl.durationMs / 1000).toFixed(1)}s</span>
          <input type="range" class="tl-scrubber" id="tl-scrub" min="0" max="${tpl.durationMs}" step="20" value="${currentTimeMs}" />
          <label style="display:flex;align-items:center;gap:4px;">Speed
            <select class="select" id="tl-speed" style="width:68px;padding:3px 5px;">
              <option value="0.5">0.5x</option>
              <option value="1" selected>1x</option>
              <option value="1.5">1.5x</option>
              <option value="2">2x</option>
            </select>
          </label>
          <label style="display:flex;align-items:center;gap:4px;">Duration(s)
            <input type="number" class="input" id="tl-dur" min="2" max="60" step="0.5" style="width:62px;padding:3px 6px;" value="${tpl.durationMs / 1000}" />
          </label>
          <label style="display:flex;align-items:center;gap:4px;cursor:pointer;">
            <input type="checkbox" id="tl-loop" ${tpl.loop !== false ? "checked" : ""} /> Loop
          </label>
          <button class="btn btn-xs btn-accent" id="tl-add-kf">◆ + Keyframe</button>
          <span id="ed-autosave" style="color:var(--text-muted);font-size:0.75rem;margin-left:auto;">Auto-save ready</span>
        </div>
        <div class="tl-tracks" id="tl-tracks"></div>
      </footer>
    </div>
  `;

  const canvas = container.querySelector("#ed-canvas");
  renderer = new MotionRenderer(canvas, { quality, showGuides: true });
  renderer.selectedLayerId = selectedId;

  const commit = (reason = "edit") => {
    history.push(tpl);
    updateUndoButtons();
    scheduleAutoSave();
    renderLayerList();
    renderTimelineTracks();
    drawFrame();
  };

  const scheduleAutoSave = () => {
    clearTimeout(autoSaveTimer);
    const badge = container.querySelector("#ed-autosave");
    if (badge) badge.textContent = "Saving draft...";
    autoSaveTimer = setTimeout(() => {
      try {
        localStorage.setItem(`mg_draft_${tpl.id}`, JSON.stringify({ title: projectTitle, tpl, savedAt: Date.now() }));
        if (badge) badge.textContent = `Draft auto-saved ${new Date().toLocaleTimeString()}`;
      } catch {
        if (badge) badge.textContent = "Draft too large for localStorage — use Save";
      }
    }, 650);
  };

  const updateUndoButtons = () => {
    const u = container.querySelector("#ed-undo");
    const r = container.querySelector("#ed-redo");
    if (u) u.disabled = !history.canUndo();
    if (r) r.disabled = !history.canRedo();
  };

  const getSelectedLayer = () => tpl.layers.find((l) => l.id === selectedId) || null;

  const drawFrame = () => {
    lastHitBoxes = renderer.render(tpl, currentTimeMs, { playing }) || [];
    const perf = container.querySelector("#ed-perf");
    if (perf) {
      perf.textContent = `Canvas 2D • ${tpl.dimensions.width}×${tpl.dimensions.height} • ${quality} • ${renderer.lastRenderTimeMs.toFixed(1)}ms`;
    }
    const timeEl = container.querySelector("#tl-time");
    const scrub = container.querySelector("#tl-scrub");
    if (timeEl) timeEl.textContent = `${(currentTimeMs / 1000).toFixed(1)}s / ${(tpl.durationMs / 1000).toFixed(1)}s`;
    if (scrub && document.activeElement !== scrub) scrub.value = Math.round(currentTimeMs);
  };

  const tick = (now) => {
    const dt = now - lastTick;
    lastTick = now;
    if (playing) {
      currentTimeMs += dt * speed;
      if (tpl.loop !== false) {
        currentTimeMs = currentTimeMs % tpl.durationMs;
      } else if (currentTimeMs >= tpl.durationMs) {
        currentTimeMs = tpl.durationMs;
        playing = false;
        const pb = container.querySelector("#tl-play");
        if (pb) pb.textContent = "▶ Play";
      }
    }
    drawFrame();
    rafId = requestAnimationFrame(tick);
  };

  const renderLayerList = () => {
    const el = container.querySelector("#ed-layers");
    if (!el) return;
    // Show top-most layer first for intuitive visual editing
    const reversed = [...tpl.layers].map((l, i) => ({ l, i })).reverse();
    el.innerHTML = reversed.map(({ l, i }) => {
      const icon = l.type === "text" ? "T" : l.type === "image" ? "🖼" : l.type === "video" ? "▶" : l.type === "ornament" ? "✦" : "■";
      return `
        <div class="layer-item ${l.id === selectedId ? "selected" : ""}" data-lid="${esc(l.id)}">
          <span>${icon}</span>
          <span class="layer-name" style="opacity:${l.visible === false ? 0.45 : 1}">${esc(l.name || l.id)}</span>
          <span class="layer-controls">
            <button class="icon-btn" data-act="up" data-idx="${i}" title="Bring Forward">↑</button>
            <button class="icon-btn" data-act="down" data-idx="${i}" title="Send Backward">↓</button>
            <button class="icon-btn" data-act="eye" data-idx="${i}" title="Toggle Visibility">${l.visible === false ? "🚫" : "👁"}</button>
            <button class="icon-btn" data-act="lock" data-idx="${i}" title="Lock/Unlock">${l.locked ? "🔒" : "🔓"}</button>
          </span>
        </div>
      `;
    }).join("");

    el.querySelectorAll(".layer-item").forEach((item) => {
      item.addEventListener("click", (e) => {
        const actBtn = e.target.closest("[data-act]");
        if (actBtn) {
          e.stopPropagation();
          const idx = Number(actBtn.dataset.idx);
          const act = actBtn.dataset.act;
          if (act === "up" && idx < tpl.layers.length - 1) {
            [tpl.layers[idx], tpl.layers[idx + 1]] = [tpl.layers[idx + 1], tpl.layers[idx]];
            commit("reorder");
          } else if (act === "down" && idx > 0) {
            [tpl.layers[idx], tpl.layers[idx - 1]] = [tpl.layers[idx - 1], tpl.layers[idx]];
            commit("reorder");
          } else if (act === "eye") {
            tpl.layers[idx].visible = tpl.layers[idx].visible === false ? true : false;
            commit("visibility");
          } else if (act === "lock") {
            tpl.layers[idx].locked = !tpl.layers[idx].locked;
            commit("lock");
          }
          return;
        }
        selectedId = item.dataset.lid;
        renderer.selectedLayerId = selectedId;
        renderLayerList();
        renderProps();
        drawFrame();
      });
    });
  };

  const renderTimelineTracks = () => {
    const el = container.querySelector("#tl-tracks");
    if (!el) return;
    const dur = Math.max(1000, tpl.durationMs);
    el.innerHTML = tpl.layers.map((l) => {
      const start = l.entrance?.delayMs || 0;
      const color = l.id === selectedId ? "#38bdf8" : l.type === "text" ? "#f59e0b" : l.type === "image" ? "#10b981" : "#8b5cf6";
      const leftPct = Math.min(95, (start / dur) * 100);
      const widthPct = Math.max(4, 100 - leftPct);
      const dots = (l.keyframes || []).map((kf) =>
        `<span class="tl-kf-dot" title="${kf.timeMs}ms" style="left:${Math.min(100, (kf.timeMs / dur) * 100)}%"></span>`
      ).join("");
      return `
        <div class="tl-track">
          <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:${l.id === selectedId ? "#fff" : "var(--text-muted)"}">${esc(l.name || l.id)}</span>
          <div class="tl-track-bar">
            <div class="tl-bar-fill" style="left:${leftPct}%;width:${widthPct}%;background:${color};"></div>
            ${dots}
          </div>
        </div>
      `;
    }).join("");
  };

  const renderProps = () => {
    const el = container.querySelector("#ed-props");
    if (!el) return;
    const l = getSelectedLayer();
    const bg = tpl.background || { type: "gradient", colors: ["#0f172a", "#1e1b4b"], angle: 135, motif: "none" };
    const pt = tpl.particles || { enabled: false, type: "sparkles", color: "#f5c451", count: 40, speed: 0.8 };

    el.innerHTML = `
      ${l ? `
      <div class="prop-group">
        <div class="prop-title" style="display:flex;justify-content:space-between;align-items:center;">
          <span>${esc(l.name)} (${l.type})</span>
          <span style="display:flex;gap:4px;">
            <button class="btn btn-xs" id="prop-dup">${t(ctx.lang, "duplicate_layer")}</button>
            <button class="btn btn-xs btn-danger" id="prop-del">${t(ctx.lang, "delete_layer")}</button>
          </span>
        </div>

        ${l.type === "text" ? `
          <label class="field">Text (English / हिंदी)
            <textarea class="textarea" data-p="text">${esc(l.text || "")}</textarea>
          </label>
          <label class="field">Font Family
            <select class="select" data-p="fontFamily">
              ${FONT_CHOICES.map((f) => `<option value='${f.value}' ${l.fontFamily === f.value ? "selected" : ""}>${f.label}</option>`).join("")}
            </select>
          </label>
          <div class="prop-row">
            <label class="field">Size <input type="number" class="input" data-p="fontSize" data-num="1" value="${l.fontSize || 42}" min="10" max="180" /></label>
            <label class="field">Color <input type="color" class="input" data-p="color" value="${toHex(l.color, "#ffffff")}" style="padding:2px;height:34px;" /></label>
          </div>
          <div class="prop-row">
            <label class="field">Align
              <select class="select" data-p="align">
                <option value="left" ${l.align === "left" ? "selected" : ""}>Left</option>
                <option value="center" ${!l.align || l.align === "center" ? "selected" : ""}>Center</option>
                <option value="right" ${l.align === "right" ? "selected" : ""}>Right</option>
              </select>
            </label>
            <label class="field">Weight
              <select class="select" data-p="fontWeight" data-num="1">
                ${[400, 500, 600, 700, 800, 900].map((w) => `<option value="${w}" ${(l.fontWeight || 700) == w ? "selected" : ""}>${w}</option>`).join("")}
              </select>
            </label>
          </div>
        ` : ""}

        ${l.type === "image" ? `
          <label class="field">Upload Photo (PNG/JPG/WebP)
            <input type="file" accept="image/*" class="input" id="prop-img-file" />
          </label>
          <div class="prop-row">
            <label class="field">Mask
              <select class="select" data-p="mask">
                ${["rounded", "circle", "arch", "diamond", "heart", "rect"].map((m) => `<option value="${m}" ${(l.mask || "rounded") === m ? "selected" : ""}>${m}</option>`).join("")}
              </select>
            </label>
            <label class="field">Border Color <input type="color" class="input" data-p="borderColor" value="${toHex(l.borderColor, "#f5c451")}" style="padding:2px;height:34px;" /></label>
          </div>
          ${l.src ? `<button class="btn btn-xs btn-danger" id="prop-clear-src">Remove Photo</button>` : ""}
        ` : ""}

        ${l.type === "video" ? `
          <label class="field">Upload Optional Video Clip
            <input type="file" accept="video/mp4,video/webm" class="input" id="prop-vid-file" />
          </label>
        ` : ""}

        ${l.type === "shape" ? `
          <div class="prop-row">
            <label class="field">Shape
              <select class="select" data-p="shapeType">
                ${["rounded_rect", "rect", "circle", "ellipse", "ring", "diamond", "heart", "star", "triangle", "arch", "pill", "line", "polaroid_frame"].map((s) => `<option value="${s}" ${l.shapeType === s ? "selected" : ""}>${s}</option>`).join("")}
              </select>
            </label>
            <label class="field">Fill <input type="color" class="input" data-p="fill" value="${toHex(l.fill, "#ffffff")}" style="padding:2px;height:34px;" /></label>
          </div>
        ` : ""}

        ${l.type === "ornament" ? `
          <div class="prop-row">
            <label class="field">Primary <input type="color" class="input" data-p="color" value="${toHex(l.color, "#f5c451")}" style="padding:2px;height:34px;" /></label>
            <label class="field">Secondary <input type="color" class="input" data-p="secondaryColor" value="${toHex(l.secondaryColor, "#ffffff")}" style="padding:2px;height:34px;" /></label>
          </div>
        ` : ""}

        <div class="prop-row">
          <label class="field">X <input type="number" class="input" data-p="x" data-num="1" value="${Math.round(l.x)}" /></label>
          <label class="field">Y <input type="number" class="input" data-p="y" data-num="1" value="${Math.round(l.y)}" /></label>
        </div>
        <div class="prop-row">
          <label class="field">Scale <input type="number" class="input" id="prop-scale" step="0.05" min="0.1" max="4" value="${(l.scaleX ?? 1).toFixed(2)}" /></label>
          <label class="field">Rotate° <input type="number" class="input" data-p="rotation" data-num="1" value="${Math.round(l.rotation || 0)}" /></label>
        </div>
        <label class="field">Opacity (${Math.round((l.opacity ?? 1) * 100)}%)
          <input type="range" min="0" max="1" step="0.02" data-p="opacity" data-num="1" value="${l.opacity ?? 1}" />
        </label>
        <div class="prop-row">
          <label class="field">Entrance
            <select class="select" data-p="entrance.type">
              ${[...ALLOWED_ENTRANCES].map((e) => `<option value="${e}" ${(l.entrance?.type || "fade") === e ? "selected" : ""}>${e}</option>`).join("")}
            </select>
          </label>
          <label class="field">Easing
            <select class="select" data-p="entrance.easing">
              ${[...ALLOWED_EASINGS].map((e) => `<option value="${e}" ${(l.entrance?.easing || "easeOutCubic") === e ? "selected" : ""}>${e}</option>`).join("")}
            </select>
          </label>
        </div>
        <div class="prop-row">
          <label class="field">Delay(ms) <input type="number" class="input" data-p="entrance.delayMs" data-num="1" min="0" step="50" value="${l.entrance?.delayMs || 0}" /></label>
          <label class="field">Exit
            <select class="select" data-p="exit.type">
              ${[...ALLOWED_EXITS].map((e) => `<option value="${e}" ${(l.exit?.type || "fade") === e ? "selected" : ""}>${e}</option>`).join("")}
            </select>
          </label>
        </div>
      </div>
      ` : `<div class="prop-group"><span style="color:var(--text-muted);font-size:0.84rem;">Select any layer to edit properties.</span></div>`}

      <div class="prop-group">
        <div class="prop-title">${t(ctx.lang, "background")}</div>
        <div class="prop-row">
          <label class="field">Type
            <select class="select" id="bg-type">
              <option value="solid" ${bg.type === "solid" ? "selected" : ""}>Solid</option>
              <option value="gradient" ${bg.type === "gradient" ? "selected" : ""}>Gradient</option>
              <option value="radial" ${bg.type === "radial" ? "selected" : ""}>Radial</option>
            </select>
          </label>
          <label class="field">Motif
            <select class="select" id="bg-motif">
              ${["none", "mandala", "sunburst", "grid", "waves", "bokeh", "halftone", "diamonds"].map((m) => `<option value="${m}" ${(bg.motif || "none") === m ? "selected" : ""}>${m}</option>`).join("")}
            </select>
          </label>
        </div>
        <div class="prop-row">
          <label class="field">Color 1 <input type="color" class="input" id="bg-c1" value="${toHex(bg.colors?.[0], "#0f172a")}" style="padding:2px;height:34px;" /></label>
          <label class="field">Color 2 <input type="color" class="input" id="bg-c2" value="${toHex(bg.colors?.[1] || bg.colors?.[0], "#1e1b4b")}" style="padding:2px;height:34px;" /></label>
        </div>
      </div>

      <div class="prop-group">
        <div class="prop-title" style="display:flex;justify-content:space-between;align-items:center;">
          <span>${t(ctx.lang, "particles")}</span>
          <input type="checkbox" id="pt-en" ${pt.enabled ? "checked" : ""} />
        </div>
        <div class="prop-row">
          <label class="field">Type
            <select class="select" id="pt-type">
              ${[...ALLOWED_PARTICLE_TYPES].map((p) => `<option value="${p}" ${pt.type === p ? "selected" : ""}>${p}</option>`).join("")}
            </select>
          </label>
          <label class="field">Count <input type="number" class="input" id="pt-count" min="0" max="120" value="${pt.count ?? 40}" /></label>
        </div>
        <div class="prop-row">
          <label class="field">Color <input type="color" class="input" id="pt-col" value="${toHex(pt.color, "#f5c451")}" style="padding:2px;height:34px;" /></label>
          <label class="field">Speed <input type="number" class="input" id="pt-spd" step="0.1" min="0.1" max="3" value="${pt.speed ?? 0.8}" /></label>
        </div>
      </div>
    `;

    // Layer property bindings
    el.querySelectorAll("[data-p]").forEach((inp) => {
      const evt = inp.tagName === "SELECT" || inp.type === "color" ? "change" : "input";
      inp.addEventListener(evt, () => {
        if (!l) return;
        const prop = inp.dataset.p;
        const val = inp.dataset.num ? Number(inp.value) : inp.value;
        if (prop.includes(".")) {
          const [a, b] = prop.split(".");
          l[a] = l[a] || {};
          l[a][b] = val;
        } else {
          l[prop] = val;
        }
        drawFrame();
        scheduleAutoSave();
      });
      inp.addEventListener("change", () => { if (l) commit("prop"); });
    });

    const scaleInp = el.querySelector("#prop-scale");
    if (scaleInp && l) {
      scaleInp.addEventListener("input", () => {
        const v = Math.max(0.1, Number(scaleInp.value) || 1);
        l.scaleX = v; l.scaleY = v;
        drawFrame();
      });
      scaleInp.addEventListener("change", () => commit("scale"));
    }

    const dupBtn = el.querySelector("#prop-dup");
    if (dupBtn && l) {
      dupBtn.addEventListener("click", () => {
        const copy = cloneTemplate(l);
        copy.id = `${l.type}_${Date.now().toString(36)}`;
        copy.name = `${l.name} Copy`;
        copy.x += 28; copy.y += 28;
        tpl.layers.push(copy);
        selectedId = copy.id;
        renderer.selectedLayerId = selectedId;
        renderProps();
        commit("duplicate");
      });
    }

    const delBtn = el.querySelector("#prop-del");
    if (delBtn && l) {
      delBtn.addEventListener("click", () => {
        if (tpl.layers.length <= 1) return ctx.toast("At least one layer is required.", "error");
        tpl.layers = tpl.layers.filter((x) => x.id !== l.id);
        selectedId = tpl.layers[tpl.layers.length - 1]?.id || null;
        renderer.selectedLayerId = selectedId;
        renderProps();
        commit("delete");
      });
    }

    const imgFile = el.querySelector("#prop-img-file");
    if (imgFile && l) {
      imgFile.addEventListener("change", async () => {
        const file = imgFile.files?.[0];
        if (!file) return;
        const dataUri = await readImageCompressed(file, 960);
        l.src = dataUri;
        ctx.toast(`Photo loaded into "${l.name}"`, "success");
        renderProps();
        commit("photo");
      });
    }

    const clearSrc = el.querySelector("#prop-clear-src");
    if (clearSrc && l) {
      clearSrc.addEventListener("click", () => { l.src = ""; renderProps(); commit("clear_photo"); });
    }

    const vidFile = el.querySelector("#prop-vid-file");
    if (vidFile && l) {
      vidFile.addEventListener("change", async () => {
        const file = vidFile.files?.[0];
        if (!file) return;
        if (file.size > 15 * 1024 * 1024) return ctx.toast("Video must be under 15MB for embedded templates.", "error");
        const reader = new FileReader();
        reader.onload = () => { l.src = reader.result; ctx.toast("Video asset attached!", "success"); commit("video"); };
        reader.readAsDataURL(file);
      });
    }

    // Background bindings
    const syncBg = () => {
      tpl.background = {
        ...tpl.background,
        type: el.querySelector("#bg-type").value,
        motif: el.querySelector("#bg-motif").value,
        colors: [el.querySelector("#bg-c1").value, el.querySelector("#bg-c2").value]
      };
      commit("bg");
    };
    ["#bg-type", "#bg-motif", "#bg-c1", "#bg-c2"].forEach((s) => el.querySelector(s)?.addEventListener("change", syncBg));

    // Particle bindings
    const syncPt = () => {
      tpl.particles = {
        ...(tpl.particles || {}),
        enabled: el.querySelector("#pt-en").checked,
        type: el.querySelector("#pt-type").value,
        count: Math.max(0, Math.min(120, Number(el.querySelector("#pt-count").value) || 0)),
        maxLowEndCount: 18,
        color: el.querySelector("#pt-col").value,
        speed: Number(el.querySelector("#pt-spd").value) || 0.8
      };
      renderer.particleSeeds.clear();
      commit("particles");
    };
    ["#pt-en", "#pt-type", "#pt-count", "#pt-col", "#pt-spd"].forEach((s) => el.querySelector(s)?.addEventListener("change", syncPt));
  };

  // Pointer Drag-and-Drop on Canvas (works for mouse + touch!)
  const toCanvasCoords = (ev) => {
    const rect = canvas.getBoundingClientRect();
    const scaleX = tpl.dimensions.width / rect.width;
    const scaleY = tpl.dimensions.height / rect.height;
    return {
      x: (ev.clientX - rect.left) * scaleX,
      y: (ev.clientY - rect.top) * scaleY
    };
  };

  canvas.addEventListener("pointerdown", (ev) => {
    const pt = toCanvasCoords(ev);
    // Hit test from top layer downward
    for (let i = lastHitBoxes.length - 1; i >= 0; i--) {
      const b = lastHitBoxes[i];
      if (Math.abs(pt.x - b.x) <= b.width / 2 + 12 && Math.abs(pt.y - b.y) <= b.height / 2 + 12) {
        selectedId = b.id;
        renderer.selectedLayerId = selectedId;
        const lyr = getSelectedLayer();
        if (lyr && !lyr.locked) {
          dragState = { id: lyr.id, offX: pt.x - lyr.x, offY: pt.y - lyr.y, moved: false };
          canvas.setPointerCapture(ev.pointerId);
        }
        renderLayerList();
        renderProps();
        drawFrame();
        return;
      }
    }
  });

  canvas.addEventListener("pointermove", (ev) => {
    if (!dragState) return;
    const lyr = tpl.layers.find((x) => x.id === dragState.id);
    if (!lyr) return;
    const pt = toCanvasCoords(ev);
    lyr.x = Math.round(pt.x - dragState.offX);
    lyr.y = Math.round(pt.y - dragState.offY);
    dragState.moved = true;
    drawFrame();
  });

  const endDrag = () => {
    if (dragState?.moved) {
      renderProps();
      commit("drag");
    }
    dragState = null;
  };
  canvas.addEventListener("pointerup", endDrag);
  canvas.addEventListener("pointercancel", endDrag);

  // Add Layer buttons
  const addLayer = (layer) => {
    tpl.layers.push(layer);
    selectedId = layer.id;
    renderer.selectedLayerId = selectedId;
    renderProps();
    commit("add_layer");
  };
  container.querySelector("#add-text").addEventListener("click", () => addLayer({
    id: `txt_${Date.now().toString(36)}`, name: "New Text", type: "text",
    visible: true, locked: false, editable: true,
    x: tpl.dimensions.width / 2, y: tpl.dimensions.height / 2, width: 420, height: 80,
    rotation: 0, scaleX: 1, scaleY: 1, opacity: 1,
    text: "आपका टेक्स्ट / Your Text", fontFamily: FONT_CHOICES[0].value, fontSize: 44, fontWeight: 700,
    color: "#ffffff", align: "center", lineHeight: 1.25,
    entrance: { type: "popIn", durationMs: 700, delayMs: 0, easing: "easeOutBack" },
    exit: { type: "fade", durationMs: 450, easing: "easeInOutCubic" }, keyframes: []
  }));
  container.querySelector("#add-shape").addEventListener("click", () => addLayer({
    id: `shp_${Date.now().toString(36)}`, name: "New Shape", type: "shape", shapeType: "rounded_rect",
    visible: true, locked: false, editable: true,
    x: tpl.dimensions.width / 2, y: tpl.dimensions.height / 2, width: 220, height: 140,
    rotation: 0, scaleX: 1, scaleY: 1, opacity: 0.85, fill: "#f59e0b", radius: 22,
    entrance: { type: "zoomIn", durationMs: 650, delayMs: 0, easing: "easeOutCubic" },
    exit: { type: "fade", durationMs: 450, easing: "easeInOutCubic" }, keyframes: []
  }));
  container.querySelector("#add-image").addEventListener("click", () => addLayer({
    id: `img_${Date.now().toString(36)}`, name: "Photo Placeholder", type: "image",
    visible: true, locked: false, editable: true,
    x: tpl.dimensions.width / 2, y: tpl.dimensions.height / 2, width: 280, height: 280,
    rotation: 0, scaleX: 1, scaleY: 1, opacity: 1, src: "", placeholderLabel: "Add Photo",
    mask: "rounded", radius: 20, borderColor: "#ffffff", borderWidth: 6,
    entrance: { type: "zoomIn", durationMs: 750, delayMs: 0, easing: "easeOutBack" },
    exit: { type: "fade", durationMs: 450, easing: "easeInOutCubic" }, keyframes: []
  }));
  container.querySelector("#add-video").addEventListener("click", () => addLayer({
    id: `vid_${Date.now().toString(36)}`, name: "Video Layer", type: "video",
    visible: true, locked: false, editable: true,
    x: tpl.dimensions.width / 2, y: tpl.dimensions.height / 2, width: 320, height: 190,
    rotation: 0, scaleX: 1, scaleY: 1, opacity: 1, src: "", placeholderLabel: "Optional Video Clip",
    mask: "rounded", radius: 16,
    entrance: { type: "fade", durationMs: 600, delayMs: 0, easing: "easeOutCubic" },
    exit: { type: "fade", durationMs: 450, easing: "easeInOutCubic" }, keyframes: []
  }));

  // Toolbar controls
  container.querySelector("#ed-back").addEventListener("click", () => { location.hash = "#/library"; });
  container.querySelector("#ed-title").addEventListener("input", (e) => { projectTitle = e.target.value; scheduleAutoSave(); });
  container.querySelector("#ed-aspect").addEventListener("change", (e) => {
    tpl = computeAspectRatioUpdate(tpl, e.target.value);
    commit("aspect");
    ctx.toast(`Switched to ${e.target.value}`, "success");
  });
  container.querySelector("#ed-quality").addEventListener("change", (e) => {
    quality = e.target.value;
    renderer.setQuality(quality);
    drawFrame();
  });
  container.querySelector("#ed-undo").addEventListener("click", () => {
    const prev = history.undo();
    if (prev) { tpl = prev; updateUndoButtons(); renderLayerList(); renderProps(); renderTimelineTracks(); drawFrame(); }
  });
  container.querySelector("#ed-redo").addEventListener("click", () => {
    const next = history.redo();
    if (next) { tpl = next; updateUndoButtons(); renderLayerList(); renderProps(); renderTimelineTracks(); drawFrame(); }
  });
  container.querySelector("#ed-fs").addEventListener("click", () => {
    const wrap = container.querySelector("#ed-canvas-wrap");
    if (document.fullscreenElement) document.exitFullscreen();
    else wrap.requestFullscreen?.().catch(() => ctx.toast("Fullscreen unavailable in this window.", "error"));
  });

  const doSave = async (asTemplate = false) => {
    try {
      const res = await API.saveProject({
        id: projectId,
        title: projectTitle || tpl.name.en,
        basePresetId: tpl.id,
        template: tpl,
        isSavedTemplate: asTemplate
      });
      projectId = res.id;
      ctx.toast(asTemplate ? "Saved to Saved Templates!" : "Project saved to database!", "success");
    } catch (err) {
      ctx.toast(`Save failed: ${err.message}`, "error");
    }
  };
  container.querySelector("#ed-save").addEventListener("click", () => doSave(false));
  container.querySelector("#ed-save-tpl").addEventListener("click", () => doSave(true));
  container.querySelector("#ed-submit-approval").addEventListener("click", async () => {
    try {
      const res = await API.submitForApproval(tpl, projectTitle || tpl.name?.en);
      ctx.toast(`Submitted "${projectTitle}" to Admin Approvals (#/admin)!`, "success");
    } catch (err) {
      ctx.toast(`Submit failed: ${err.message}`, "error");
    }
  });

  // Helper to render the final design cleanly without editor selection handles
  const renderCleanDataUrl = (timeMs = currentTimeMs, mime = "image/png") => {
    const prevGuides = renderer.showGuides;
    const prevScale = renderer.quality;
    renderer.showGuides = false;
    renderer.setQuality("high");
    renderer.render(tpl, timeMs, { forceScale: 1.0, playing: false });
    const url = canvas.toDataURL(mime, 0.95);
    renderer.showGuides = prevGuides;
    renderer.setQuality(prevScale);
    drawFrame();
    return url;
  };

  container.querySelector("#ed-exp-png").addEventListener("click", () => {
    try {
      const dataUrl = renderCleanDataUrl(currentTimeMs, "image/png");
      const a = document.createElement("a");
      a.href = dataUrl;
      a.download = `${tpl.id}-design.png`;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => a.remove(), 300);
      ctx.toast(`Saved ${tpl.id}-design.png to Downloads / Gallery!`, "success");
    } catch (err) { ctx.toast(err.message, "error"); }
  });

  container.querySelector("#ed-share").addEventListener("click", async () => {
    try {
      const dataUrl = renderCleanDataUrl(currentTimeMs, "image/png");
      const resp = await fetch(dataUrl);
      const blob = await resp.blob();
      const file = new File([blob], `${tpl.id}-design.png`, { type: "image/png" });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: projectTitle || tpl.name?.en || "MotionCraft Design",
          text: "Created with MotionCraft Builder",
          files: [file]
        });
        ctx.toast("Shared / saved successfully!", "success");
      } else {
        // Desktop fallback: download PNG directly
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `${tpl.id}-design.png`;
        document.body.appendChild(a);
        a.click();
        setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 400);
        ctx.toast("Direct Share unavailable on desktop — saved PNG to Downloads!", "info");
      }
    } catch (err) {
      if (err && err.name !== "AbortError") ctx.toast(`Share failed: ${err.message}`, "error");
    }
  });

  container.querySelector("#ed-exp-webm").addEventListener("click", () => {
    const btn = container.querySelector("#ed-exp-webm");
    if (typeof MediaRecorder === "undefined" || typeof canvas.captureStream !== "function") {
      return ctx.toast("Video recording is not supported in this browser.", "error");
    }
    const prevGuides = renderer.showGuides;
    const prevPlaying = playing;
    const prevTime = currentTimeMs;
    const prevScale = quality;
    const durMs = Math.min(12000, Math.max(2000, tpl.durationMs || 8000));
    btn.disabled = true;
    btn.textContent = "⏺ Recording...";
    playing = false;
    renderer.showGuides = false;
    renderer.setQuality("high");

    const mime = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
      ? "video/webm;codecs=vp9"
      : MediaRecorder.isTypeSupported("video/webm") ? "video/webm" : "";
    const stream = canvas.captureStream(30);
    const recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
    const chunks = [];
    recorder.ondataavailable = (e) => { if (e.data && e.data.size > 0) chunks.push(e.data); };
    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: "video/webm" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${tpl.id}-animation.webm`;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 600);
      renderer.showGuides = prevGuides;
      renderer.setQuality(prevScale);
      currentTimeMs = prevTime;
      playing = prevPlaying;
      btn.disabled = false;
      btn.textContent = "🎬 Video";
      ctx.toast(`Downloaded ${tpl.id}-animation.webm!`, "success");
    };

    recorder.start();
    const recStart = performance.now();
    const stepRec = (now) => {
      const elapsed = now - recStart;
      renderer.render(tpl, Math.min(durMs, elapsed), { forceScale: 1.0, playing: true });
      if (elapsed < durMs) {
        requestAnimationFrame(stepRec);
      } else {
        recorder.stop();
      }
    };
    requestAnimationFrame(stepRec);
  });

  container.querySelector("#ed-exp-json").addEventListener("click", () => {
    try {
      const info = exportTemplateAsJson(tpl);
      ctx.toast(`Exported ${info.filename}`, "success");
    } catch (err) { ctx.toast(err.message, "error"); }
  });
  container.querySelector("#ed-exp-zip").addEventListener("click", () => {
    try {
      const previewUrl = renderCleanDataUrl(currentTimeMs, "image/png");
      const info = exportTemplateAsZip(tpl, previewUrl);
      ctx.toast(`Exported ${info.filename} (preview.png + template.json + ${info.assetCount} asset(s))`, "success");
    } catch (err) { ctx.toast(err.message, "error"); }
  });

  // Timeline Controls
  container.querySelector("#tl-play").addEventListener("click", (e) => {
    playing = !playing;
    e.target.textContent = playing ? "⏸ Pause" : "▶ Play";
  });
  container.querySelector("#tl-scrub").addEventListener("input", (e) => {
    playing = false;
    container.querySelector("#tl-play").textContent = "▶ Play";
    currentTimeMs = Number(e.target.value);
    drawFrame();
  });
  container.querySelector("#tl-speed").addEventListener("change", (e) => { speed = Number(e.target.value) || 1; });
  container.querySelector("#tl-dur").addEventListener("change", (e) => {
    tpl.durationMs = Math.max(2000, Math.min(60000, Math.round((Number(e.target.value) || 8) * 1000)));
    container.querySelector("#tl-scrub").max = tpl.durationMs;
    commit("duration");
  });
  container.querySelector("#tl-loop").addEventListener("change", (e) => { tpl.loop = e.target.checked; commit("loop"); });
  container.querySelector("#tl-add-kf").addEventListener("click", () => {
    const l = getSelectedLayer();
    if (!l) return;
    l.keyframes = Array.isArray(l.keyframes) ? l.keyframes : [];
    const tMs = Math.round(currentTimeMs);
    const existing = l.keyframes.find((k) => Math.abs(k.timeMs - tMs) < 120);
    const kf = { timeMs: tMs, x: Math.round(l.x), y: Math.round(l.y), scaleX: l.scaleX ?? 1, scaleY: l.scaleY ?? 1, rotation: l.rotation ?? 0, opacity: l.opacity ?? 1, easing: "easeInOutCubic" };
    if (existing) Object.assign(existing, kf); else l.keyframes.push(kf);
    ctx.toast(`Keyframe set at ${(tMs / 1000).toFixed(1)}s on "${l.name}"`, "success");
    commit("keyframe");
  });

  // Keyboard shortcuts
  const onKey = (ev) => {
    if (["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName)) return;
    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "z") {
      ev.preventDefault();
      container.querySelector("#ed-undo")?.click();
    } else if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "y") {
      ev.preventDefault();
      container.querySelector("#ed-redo")?.click();
    } else if (ev.key === " ") {
      ev.preventDefault();
      container.querySelector("#tl-play")?.click();
    }
  };
  window.addEventListener("keydown", onKey);

  // Initial draw
  renderLayerList();
  renderProps();
  renderTimelineTracks();
  updateUndoButtons();
  rafId = requestAnimationFrame(tick);

  return () => {
    cancelAnimationFrame(rafId);
    clearTimeout(autoSaveTimer);
    window.removeEventListener("keydown", onKey);
    renderer.clearCaches();
  };
}

function readImageCompressed(file, maxDim = 960) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(img.width * scale));
        c.height = Math.max(1, Math.round(img.height * scale));
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL("image/jpeg", 0.85));
      };
      img.onerror = reject;
      img.src = reader.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function toHex(val, fallback) {
  if (typeof val === "string" && /^#[0-9a-f]{6}$/i.test(val)) return val;
  return fallback;
}

function esc(str) {
  return String(str ?? "").replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
}
