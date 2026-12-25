// apps/website/js/app.js
// Main SPA router + all 11 mandatory pages + live Canvas 2D animated thumbnails.

import { MotionRenderer } from "/packages/animation-engine/renderer.js";
import { importTemplateFromFile, exportTemplateAsJson, exportTemplateAsZip } from "/packages/template-engine/packager.js";
import { CATEGORY_META, t } from "/packages/shared-ui/i18n.js";
import { API } from "./api.js";
import { mountEditor } from "./pages/editor.js";
import { renderAdminPage } from "./pages/admin.js";

const state = {
  lang: localStorage.getItem("mg_lang") || "hi",
  user: JSON.parse(localStorage.getItem("mg_user") || '{"name":"Guest Creator","email":"customer@local"}'),
  authUser: null,
  cleanup: null,
  thumbRaf: null,
  thumbInstances: []
};

const ctx = {
  get lang() { return state.lang; },
  toast(msg, kind = "info") {
    const root = document.getElementById("toast-root");
    const div = document.createElement("div");
    div.className = `toast ${kind}`;
    div.textContent = msg;
    root.appendChild(div);
    setTimeout(() => div.remove(), 3800);
  }
};

function stopThumbLoop() {
  if (state.thumbRaf) cancelAnimationFrame(state.thumbRaf);
  state.thumbRaf = null;
  state.thumbInstances = [];
}

function startThumbLoop() {
  if (state.thumbInstances.length === 0) return;
  const start = performance.now();
  const loop = (now) => {
    const elapsed = now - start;
    for (const item of state.thumbInstances) {
      if (!document.body.contains(item.canvas)) continue;
      item.renderer.render(item.tpl, item.offset + elapsed, { forceScale: item.scale });
    }
    state.thumbRaf = requestAnimationFrame(loop);
  };
  state.thumbRaf = requestAnimationFrame(loop);
}

function registerLiveCanvas(canvas, tpl, scale = 0.28, offset = 2100) {
  const renderer = new MotionRenderer(canvas, { quality: "low" });
  renderer.render(tpl, offset, { forceScale: scale });
  state.thumbInstances.push({ canvas, tpl, renderer, scale, offset });
}

function renderTopbar(routeKey) {
  const bar = document.getElementById("topbar");
  const nav = [
    ["home", "#/", t(state.lang, "nav_home")],
    ["library", "#/library", t(state.lang, "nav_library")],
    ["categories", "#/categories", t(state.lang, "nav_categories")],
    ["projects", "#/projects", t(state.lang, "nav_projects")],
    ["saved", "#/saved", t(state.lang, "nav_saved")],
    ["import", "#/import", t(state.lang, "nav_import")],
    ["account", "#/account", t(state.lang, "nav_account")],
    ["help", "#/help", t(state.lang, "nav_help")],
    ["admin", "#/admin", t(state.lang, "nav_admin")]
  ];
  bar.innerHTML = `
    <a class="brand" href="#/">
      <span class="brand-mark">M</span>
      <span>${t(state.lang, "brand")}</span>
    </a>
    <nav class="nav-links">
      ${nav.map(([k, href, lbl]) => `<a class="nav-link ${routeKey === k ? "active" : ""}" href="${href}">${lbl}</a>`).join("")}
    </nav>
    <div class="nav-actions">
      <button class="btn btn-sm" id="lang-toggle">${state.lang === "hi" ? "EN" : "हिंदी"}</button>
      ${state.authUser
        ? `<button class="btn btn-sm" id="auth-btn" title="Account / Logout">${state.authUser.role === "admin" ? "🛡 " : "👤 "}${esc(state.authUser.name)}</button>`
        : `<button class="btn btn-sm btn-accent" id="auth-btn">🔐 ${state.lang === "hi" ? "लॉगिन" : "Login"}</button>`}
      <a class="btn btn-sm btn-primary" href="#/editor/wedding-06-royal-indian-wedding">${t(state.lang, "nav_editor")}</a>
    </div>
  `;
  bar.querySelector("#lang-toggle").addEventListener("click", () => {
    state.lang = state.lang === "hi" ? "en" : "hi";
    localStorage.setItem("mg_lang", state.lang);
    route();
  });
  bar.querySelector("#auth-btn").addEventListener("click", () => {
    if (state.authUser) {
      location.hash = state.authUser.role === "admin" ? "#/admin" : "#/account";
    } else {
      openAuthModal();
    }
  });
}

function openAuthModal(defaultTab = "login") {
  const modal = document.getElementById("modal-root");
  let tab = defaultTab;

  const paint = () => {
    modal.classList.remove("hidden");
    modal.innerHTML = `
      <div class="modal-box" style="width:min(440px,94vw);display:flex;flex-direction:column;gap:14px;">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <h2 style="margin:0;font-size:1.25rem;">${tab === "login" ? "🔐 Sign In" : "✨ Create Account"}</h2>
          <button class="btn btn-xs" id="m-close">✕</button>
        </div>
        <div style="display:flex;gap:6px;">
          <button class="pill ${tab === "login" ? "active" : ""}" id="m-tab-login">Login</button>
          <button class="pill ${tab === "register" ? "active" : ""}" id="m-tab-reg">Sign Up</button>
          <button class="pill" id="m-go-admin" style="margin-left:auto;">🛡 Admin Panel</button>
        </div>
        ${tab === "register" ? `<label class="field">Full Name <input class="input" id="m-name" placeholder="Rahul Sharma" /></label>` : ""}
        <label class="field">Email (Login ID) <input class="input" id="m-email" type="email" placeholder="you@example.com" autocomplete="username" /></label>
        <label class="field">Password <input class="input" id="m-pass" type="password" placeholder="Min 6 characters" autocomplete="${tab === "login" ? "current-password" : "new-password"}" /></label>
        <button class="btn btn-primary" id="m-submit">${tab === "login" ? "Sign In" : "Create Account"}</button>
        <div id="m-err" style="color:#fda4af;font-size:0.84rem;"></div>
        <p style="margin:0;font-size:0.76rem;color:var(--text-muted);">
          Admin login: <code>admin@motioncraft.local</code> (password via <code>#/admin</code> panel).
        </p>
      </div>
    `;
    modal.querySelector("#m-close").addEventListener("click", () => modal.classList.add("hidden"));
    modal.querySelector("#m-tab-login").addEventListener("click", () => { tab = "login"; paint(); });
    modal.querySelector("#m-tab-reg").addEventListener("click", () => { tab = "register"; paint(); });
    modal.querySelector("#m-go-admin").addEventListener("click", () => {
      modal.classList.add("hidden");
      location.hash = "#/admin";
    });
    const submit = async () => {
      const email = modal.querySelector("#m-email").value.trim();
      const pass = modal.querySelector("#m-pass").value;
      const errEl = modal.querySelector("#m-err");
      errEl.textContent = "";
      try {
        let res;
        if (tab === "login") {
          res = await API.login(email, pass);
        } else {
          const name = modal.querySelector("#m-name").value.trim() || "Creator";
          res = await API.register(name, email, pass, state.lang);
        }
        state.authUser = res.user;
        state.user = { name: res.user.name, email: res.user.email };
        localStorage.setItem("mg_user", JSON.stringify(state.user));
        modal.classList.add("hidden");
        ctx.toast(`Welcome, ${res.user.name}!`, "success");
        route();
      } catch (err) {
        errEl.textContent = err.message;
      }
    };
    modal.querySelector("#m-submit").addEventListener("click", submit);
    modal.querySelector("#m-pass").addEventListener("keydown", (e) => { if (e.key === "Enter") submit(); });
  };
  paint();
}

function presetCardHtml(p) {
  return `
    <article class="preset-card">
      <div class="preset-thumb" data-open-preview="${esc(p.id)}">
        <canvas data-thumb-id="${esc(p.id)}"></canvas>
        <span class="ratio-badge">${esc(p.aspectRatio)}</span>
      </div>
      <div class="preset-body">
        <div class="preset-title">${esc(state.lang === "hi" ? p.name.hi : p.name.en)}</div>
        <div class="preset-hi">${esc(state.lang === "hi" ? p.name.en : p.name.hi)} • ${esc(p.styleTag || p.category)}</div>
        <div class="preset-actions">
          <a class="btn btn-sm" style="flex:1" href="#/preview/${encodeURIComponent(p.id)}">${t(state.lang, "preview")}</a>
          <a class="btn btn-sm btn-primary" style="flex:1" href="#/editor/${encodeURIComponent(p.id)}">${t(state.lang, "customize")}</a>
        </div>
      </div>
    </article>
  `;
}

async function renderHome(root) {
  const [health, presRes, catsRes] = await Promise.all([
    API.health(),
    API.presets({ status: "published", full: "1" }),
    API.categories()
  ]);
  const featured = presRes.presets.find((p) => p.id === "wedding-06-royal-indian-wedding") || presRes.presets[0];
  const sampleGrid = presRes.presets.slice(0, 8);

  root.innerHTML = `
    <div class="container">
      <section class="hero">
        <div>
          <span class="hero-badge">✦ ${t(state.lang, "hero_badge")}</span>
          <h1>${t(state.lang, "hero_title")}</h1>
          <p>${t(state.lang, "hero_sub")}</p>
          <div class="hero-btns">
            <a class="btn btn-primary" href="#/library">${t(state.lang, "cta_browse")}</a>
            <a class="btn btn-accent" href="#/editor/${encodeURIComponent(featured?.id || "")}">${t(state.lang, "cta_open_editor")}</a>
            <a class="btn" href="#/admin">✨ ${t(state.lang, "cta_ai_maker")}</a>
          </div>
        </div>
        <div class="hero-preview-box">
          <canvas id="hero-canvas"></canvas>
        </div>
      </section>

      <section class="stats-grid">
        <div class="stat-card"><div class="stat-num">${health.presetsCount}</div><div class="stat-lbl">Editable Presets (Live DB)</div></div>
        <div class="stat-card"><div class="stat-num">4</div><div class="stat-lbl">Aspect Ratios (16:9 / 9:16 / 1:1 / 4:5)</div></div>
        <div class="stat-card"><div class="stat-num">2D / 3D</div><div class="stat-lbl">Canvas 2D Live • WebGL 3D Planned</div></div>
        <div class="stat-card"><div class="stat-num">JSON/ZIP</div><div class="stat-lbl">Portable Reusable Format</div></div>
      </section>

      <h2 style="margin:0 0 14px;">${t(state.lang, "nav_categories")}</h2>
      <section class="cat-grid">
        ${catsRes.categories.map((c) => `
          <a class="cat-card" href="#/category/${encodeURIComponent(c.id)}">
            <span class="cat-icon">${esc(c.icon)}</span>
            <span class="cat-name">${esc(state.lang === "hi" ? c.name_hi : c.name_en)}</span>
            <span class="cat-meta">${esc(state.lang === "hi" ? c.name_en : c.name_hi)}</span>
          </a>
        `).join("")}
      </section>

      <div class="page-head">
        <h2 style="margin:0;">Featured Animated Presets</h2>
        <a class="btn btn-sm" href="#/library">View All ${presRes.count} →</a>
      </div>
      <section class="preset-grid">
        ${sampleGrid.map(presetCardHtml).join("")}
      </section>
    </div>
  `;

  if (featured?.template) {
    registerLiveCanvas(root.querySelector("#hero-canvas"), featured.template, 0.52, 2200);
  }
  sampleGrid.forEach((p, idx) => {
    const cv = root.querySelector(`[data-thumb-id="${CSS.escape(p.id)}"]`);
    if (cv && p.template) registerLiveCanvas(cv, p.template, 0.25, 1900 + idx * 180);
  });
  root.querySelectorAll("[data-open-preview]").forEach((el) => {
    el.addEventListener("click", () => { location.hash = `#/preview/${encodeURIComponent(el.dataset.openPreview)}`; });
  });
  startThumbLoop();
}

async function renderLibrary(root, fixedCategory = null) {
  const [presRes, catsRes] = await Promise.all([
    API.presets({ status: "published", full: "1", ...(fixedCategory ? { category: fixedCategory } : {}) }),
    API.categories()
  ]);
  let filterCat = fixedCategory || "all";
  let query = "";

  const drawList = () => {
    stopThumbLoop();
    const list = presRes.presets.filter((p) => {
      if (filterCat !== "all" && p.category !== filterCat) return false;
      if (query && !p.name.en.toLowerCase().includes(query) && !p.name.hi.toLowerCase().includes(query) && !p.id.toLowerCase().includes(query)) return false;
      return true;
    });
    const grid = root.querySelector("#lib-grid");
    grid.innerHTML = list.length ? list.map(presetCardHtml).join("") : `<div class="panel-card">No matching presets found.</div>`;
    list.forEach((p, idx) => {
      const cv = grid.querySelector(`[data-thumb-id="${CSS.escape(p.id)}"]`);
      if (cv && p.template) registerLiveCanvas(cv, p.template, 0.24, 1900 + idx * 120);
    });
    grid.querySelectorAll("[data-open-preview]").forEach((el) => {
      el.addEventListener("click", () => { location.hash = `#/preview/${encodeURIComponent(el.dataset.openPreview)}`; });
    });
    startThumbLoop();
  };

  root.innerHTML = `
    <div class="container">
      <div class="page-head">
        <div>
          <h1 class="page-title">${fixedCategory ? esc(CATEGORY_META[fixedCategory]?.[state.lang] || fixedCategory) : t(state.lang, "nav_library")}</h1>
          <p class="page-sub">${presRes.count} validated, editable motion graphics templates — live animated Canvas 2D previews.</p>
        </div>
        <input class="input" id="lib-search" placeholder="Search presets (Hindi / English)..." style="max-width:290px;" />
      </div>
      <div class="filter-bar">
        <button class="pill ${filterCat === "all" ? "active" : ""}" data-cat="all">All</button>
        ${catsRes.categories.map((c) => `<button class="pill ${filterCat === c.id ? "active" : ""}" data-cat="${esc(c.id)}">${esc(c.icon)} ${esc(state.lang === "hi" ? c.name_hi : c.name_en)}</button>`).join("")}
      </div>
      <section class="preset-grid" id="lib-grid"></section>
    </div>
  `;

  root.querySelectorAll("[data-cat]").forEach((btn) => {
    btn.addEventListener("click", () => {
      filterCat = btn.dataset.cat;
      root.querySelectorAll("[data-cat]").forEach((b) => b.classList.toggle("active", b === btn));
      drawList();
    });
  });
  root.querySelector("#lib-search").addEventListener("input", (e) => {
    query = e.target.value.trim().toLowerCase();
    drawList();
  });
  drawList();
}

async function renderCategories(root) {
  const [cats, allPres] = await Promise.all([API.categories(), API.presets({ status: "published" })]);
  root.innerHTML = `
    <div class="container">
      <div class="page-head">
        <div>
          <h1 class="page-title">${t(state.lang, "nav_categories")}</h1>
          <p class="page-sub">Choose a celebration category to explore unique animated templates.</p>
        </div>
      </div>
      <div class="cat-grid">
        ${cats.categories.map((c) => {
          const count = allPres.presets.filter((p) => p.category === c.id).length;
          return `
            <a class="cat-card" href="#/category/${encodeURIComponent(c.id)}" style="border-top:4px solid ${esc(c.color)}">
              <span class="cat-icon">${esc(c.icon)}</span>
              <span class="cat-name">${esc(c.name_en)}</span>
              <span class="cat-meta">${esc(c.name_hi)} • ${count} presets</span>
            </a>
          `;
        }).join("")}
      </div>
    </div>
  `;
}

async function renderPreview(root, id) {
  const data = await API.preset(id);
  const tpl = data.preset;
  root.innerHTML = `
    <div class="container">
      <div class="page-head">
        <div>
          <h1 class="page-title">${esc(state.lang === "hi" ? tpl.name.hi : tpl.name.en)}</h1>
          <p class="page-sub">${esc(state.lang === "hi" ? tpl.name.en : tpl.name.hi)}</p>
        </div>
        <a class="btn btn-sm" href="#/library">← Back to Library</a>
      </div>
      <div class="preview-layout">
        <div class="preview-stage">
          <canvas id="prev-canvas"></canvas>
        </div>
        <div class="info-panel">
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <span class="status-badge status-${esc(data.status)}">${esc(data.status)}</span>
            <span class="status-badge status-draft">${esc(tpl.aspectRatio)} • ${tpl.dimensions.width}×${tpl.dimensions.height}</span>
            <span class="status-badge status-draft">${(tpl.durationMs / 1000).toFixed(1)}s loop</span>
          </div>
          <p style="margin:0;color:#cbd5e1;line-height:1.5;">${esc(tpl.metadata?.description?.[state.lang] || tpl.metadata?.description?.en || "")}</p>
          <div style="font-size:0.84rem;color:var(--text-muted);">
            <strong>Layers:</strong> ${tpl.layers.length} editable layers •
            <strong>Particles:</strong> ${tpl.particles?.enabled ? tpl.particles.type : "none"} •
            <strong>Version:</strong> v${esc(data.version)}
          </div>
          <a class="btn btn-primary" href="#/editor/${encodeURIComponent(id)}">✏ ${t(state.lang, "customize")} in Visual Editor</a>
          <div style="display:flex;gap:8px;">
            <button class="btn btn-sm" style="flex:1" id="prev-json">${t(state.lang, "export_json")}</button>
            <button class="btn btn-sm" style="flex:1" id="prev-zip">${t(state.lang, "export_zip")}</button>
          </div>
        </div>
      </div>
    </div>
  `;
  registerLiveCanvas(root.querySelector("#prev-canvas"), tpl, 0.72, 0);
  startThumbLoop();
  root.querySelector("#prev-json").addEventListener("click", () => exportTemplateAsJson(tpl));
  root.querySelector("#prev-zip").addEventListener("click", () => exportTemplateAsZip(tpl));
}

async function renderProjects(root, savedOnly = false) {
  const data = await API.projects(savedOnly);
  root.innerHTML = `
    <div class="container">
      <div class="page-head">
        <div>
          <h1 class="page-title">${savedOnly ? t(state.lang, "nav_saved") : t(state.lang, "nav_projects")}</h1>
          <p class="page-sub">Editable projects stored persistently in SQLite database.</p>
        </div>
        <a class="btn btn-primary" href="#/library">+ New from Preset</a>
      </div>
      ${data.projects.length === 0 ? `<div class="panel-card">${t(state.lang, "no_projects")}</div>` : `
        <div class="preset-grid">
          ${data.projects.map((pr) => `
            <article class="preset-card">
              <div class="preset-thumb">
                <canvas data-proj-cv="${esc(pr.id)}"></canvas>
                <span class="ratio-badge">${esc(pr.aspectRatio || "16:9")}</span>
              </div>
              <div class="preset-body">
                <div class="preset-title">${esc(pr.title)}</div>
                <div class="preset-hi">${esc(pr.updatedAt)}</div>
                <div class="preset-actions">
                  <a class="btn btn-sm btn-primary" style="flex:1" href="#/editor/project/${encodeURIComponent(pr.id)}">Open</a>
                  <button class="btn btn-sm" data-exp="${esc(pr.id)}">ZIP</button>
                  <button class="btn btn-sm btn-danger" data-del="${esc(pr.id)}">Del</button>
                </div>
              </div>
            </article>
          `).join("")}
        </div>
      `}
    </div>
  `;
  data.projects.forEach((pr, idx) => {
    const cv = root.querySelector(`[data-proj-cv="${CSS.escape(pr.id)}"]`);
    if (cv && pr.template) registerLiveCanvas(cv, pr.template, 0.24, 1800 + idx * 120);
  });
  startThumbLoop();
  root.querySelectorAll("[data-exp]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const pr = data.projects.find((x) => x.id === btn.dataset.exp);
      if (pr) exportTemplateAsZip(pr.template);
    });
  });
  root.querySelectorAll("[data-del]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      await API.deleteProject(btn.dataset.del);
      ctx.toast("Project deleted", "success");
      renderProjects(root, savedOnly);
    });
  });
}

function renderImport(root) {
  root.innerHTML = `
    <div class="container">
      <div class="page-head">
        <div>
          <h1 class="page-title">${t(state.lang, "nav_import")}</h1>
          <p class="page-sub">${t(state.lang, "import_hint")}</p>
        </div>
      </div>
      <div class="dropzone" id="imp-drop">
        <div style="font-size:2.4rem;margin-bottom:8px;">📦</div>
        <h3 style="margin:0 0 6px;">Select or Drop Template Package (.json or .zip)</h3>
        <p style="color:var(--text-muted);margin:0 0 14px;">Validated strictly against Schema v1.0.0 — zero arbitrary code execution.</p>
        <input type="file" id="imp-file" accept=".json,.zip" style="display:none;" />
        <button class="btn btn-primary" id="imp-pick">Choose File</button>
      </div>
      <div id="imp-result" style="margin-top:18px;"></div>
    </div>
  `;
  const inp = root.querySelector("#imp-file");
  const drop = root.querySelector("#imp-drop");
  const resEl = root.querySelector("#imp-result");

  const handleFile = async (file) => {
    try {
      const { template, validation } = await importTemplateFromFile(file);
      const saved = await API.saveProject({
        title: `Imported: ${template.name.en}`,
        basePresetId: template.id,
        template,
        isSavedTemplate: true
      });
      resEl.innerHTML = `
        <div class="panel-card" style="border-color:var(--success);">
          <h3 style="margin:0 0 6px;">✅ Template Imported &amp; Validated</h3>
          <p style="color:var(--text-muted);margin:0 0 10px;">${esc(template.name.en)} (${esc(template.aspectRatio)}, ${template.layers.length} layers)${validation.warnings.length ? ` • Warnings: ${validation.warnings.length}` : ""}</p>
          <a class="btn btn-primary" href="#/editor/project/${encodeURIComponent(saved.id)}">Open in Editor Now →</a>
        </div>
      `;
      ctx.toast("Imported & saved!", "success");
    } catch (err) {
      resEl.innerHTML = `<div class="panel-card" style="border-color:var(--danger);color:#fda4af;">Import failed: ${esc(err.message)}</div>`;
      ctx.toast(err.message, "error");
    }
  };

  root.querySelector("#imp-pick").addEventListener("click", () => inp.click());
  inp.addEventListener("change", () => inp.files?.[0] && handleFile(inp.files[0]));
  drop.addEventListener("dragover", (e) => { e.preventDefault(); drop.classList.add("dragover"); });
  drop.addEventListener("dragleave", () => drop.classList.remove("dragover"));
  drop.addEventListener("drop", (e) => {
    e.preventDefault(); drop.classList.remove("dragover");
    if (e.dataTransfer.files?.[0]) handleFile(e.dataTransfer.files[0]);
  });
}

function renderAccount(root) {
  const signedIn = Boolean(state.authUser);
  root.innerHTML = `
    <div class="container" style="max-width:680px;">
      <h1 class="page-title">${t(state.lang, "nav_account")}</h1>
      <p class="page-sub" style="margin-bottom:20px;">Manage your login session, profile &amp; language preference.</p>

      <div class="panel-card" style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:18px;">
        <div>
          <div style="font-weight:700;">${signedIn ? `Signed in as ${esc(state.authUser.name)}` : "Not signed in"}</div>
          <div style="font-size:0.84rem;color:var(--text-muted);">${signedIn ? `${esc(state.authUser.email)} • Role: ${esc(state.authUser.role)}` : "Sign in or create an account to save projects under your name."}</div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          ${signedIn
            ? `<button class="btn btn-sm btn-danger" id="acc-logout">Logout</button>`
            : `<button class="btn btn-sm btn-primary" id="acc-login">🔐 Login / Sign Up</button>`}
          <a class="btn btn-sm" href="#/admin">🛡 Admin Login Panel</a>
        </div>
      </div>

      <div class="panel-card" style="display:flex;flex-direction:column;gap:12px;">
        <label class="field">Full Name <input class="input" id="acc-name" value="${esc(state.user.name)}" /></label>
        <label class="field">Email <input class="input" id="acc-email" value="${esc(state.user.email)}" /></label>
        <label class="field">Interface Language
          <select class="select" id="acc-lang">
            <option value="hi" ${state.lang === "hi" ? "selected" : ""}>हिंदी (Hindi)</option>
            <option value="en" ${state.lang === "en" ? "selected" : ""}>English</option>
          </select>
        </label>
        <button class="btn btn-primary" id="acc-save">Save Profile</button>
      </div>
    </div>
  `;
  root.querySelector("#acc-login")?.addEventListener("click", () => openAuthModal("login"));
  root.querySelector("#acc-logout")?.addEventListener("click", async () => {
    await API.logout();
    state.authUser = null;
    ctx.toast("Logged out.", "info");
    route();
  });
  root.querySelector("#acc-save").addEventListener("click", async () => {
    const name = root.querySelector("#acc-name").value.trim() || "Creator";
    const email = root.querySelector("#acc-email").value.trim();
    const lang = root.querySelector("#acc-lang").value;
    try {
      await API.saveCustomer({ name, email, lang });
      state.user = { name, email };
      state.lang = lang;
      localStorage.setItem("mg_user", JSON.stringify(state.user));
      localStorage.setItem("mg_lang", lang);
      ctx.toast("Profile saved!", "success");
      route();
    } catch (e) { ctx.toast(e.message, "error"); }
  });
}

function renderHelp(root) {
  root.innerHTML = `
    <div class="container" style="max-width:860px;">
      <h1 class="page-title">${t(state.lang, "nav_help")} &amp; Documentation</h1>
      <div class="panel-card">
        <h3 style="margin-top:0;">Workflow</h3>
        <ol style="line-height:1.8;color:#cbd5e1;">
          <li>Select a category (Birthday, Wedding, Anniversary, or Picnic &amp; Travel).</li>
          <li>Preview live animated templates — zero GPU needed.</li>
          <li>Click <strong>Customize</strong> to open the drag-and-drop Visual Editor.</li>
          <li>Edit Hindi/English text, upload photos, tweak animation timeline &amp; keyframes, or change aspect ratio (<code>16:9</code>, <code>9:16</code>, <code>1:1</code>, <code>4:5</code>).</li>
          <li>Click <strong>Save</strong> to store in SQLite, or <strong>Export JSON / ZIP</strong> for portable reuse across desktop &amp; mobile.</li>
        </ol>
      </div>
      <div class="panel-card">
        <h3 style="margin-top:0;">Keyboard Shortcuts (Editor)</h3>
        <p style="color:#cbd5e1;"><code>Space</code> Play / Pause • <code>Ctrl+Z</code> Undo • <code>Ctrl+Y</code> Redo</p>
      </div>
      <div class="panel-card">
        <h3 style="margin-top:0;">Automation &amp; Multi-Agent System</h3>
        <p style="color:#cbd5e1;">Run <code>python scripts/master_automation.py</code> to execute checkpoints, validate all 20 presets, run automated tests, and generate <code>reports/QA_REPORT.md</code>.</p>
      </div>
    </div>
  `;
}

async function route() {
  if (typeof state.cleanup === "function") {
    state.cleanup();
    state.cleanup = null;
  }
  stopThumbLoop();

  const rawHash = location.hash || "#/";
  const parts = rawHash.replace(/^#\/?/, "").split("/").filter(Boolean);
  const root = document.getElementById("view-root");
  const head = parts[0] || "home";

  renderTopbar(head);

  try {
    if (head === "home" || !parts.length) {
      await renderHome(root);
    } else if (head === "library") {
      await renderLibrary(root);
    } else if (head === "category") {
      await renderLibrary(root, decodeURIComponent(parts[1] || "wedding"));
    } else if (head === "categories") {
      await renderCategories(root);
    } else if (head === "preview") {
      await renderPreview(root, decodeURIComponent(parts[1] || "wedding-06-royal-indian-wedding"));
    } else if (head === "editor") {
      if (parts[1] === "project" && parts[2]) {
        const res = await API.project(decodeURIComponent(parts[2]));
        state.cleanup = mountEditor(root, res.project.template, { projectId: res.project.id, title: res.project.title }, ctx);
      } else {
        const pid = decodeURIComponent(parts[1] || "wedding-06-royal-indian-wedding");
        const res = await API.preset(pid);
        state.cleanup = mountEditor(root, res.preset, { title: res.preset.name.en }, ctx);
      }
    } else if (head === "projects") {
      await renderProjects(root, false);
    } else if (head === "saved") {
      await renderProjects(root, true);
    } else if (head === "import") {
      renderImport(root);
    } else if (head === "account") {
      renderAccount(root);
    } else if (head === "help") {
      renderHelp(root);
    } else if (head === "admin") {
      await renderAdminPage(root, ctx);
    } else {
      await renderHome(root);
    }
  } catch (err) {
    root.innerHTML = `<div class="container"><div class="panel-card" style="border-color:var(--danger);color:#fda4af;">Error loading view: ${esc(err.message)}</div></div>`;
  }
}

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
}

window.addEventListener("hashchange", route);
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("/sw.js").catch(() => {});
}
API.me().then((u) => { state.authUser = u; }).catch(() => {}).finally(() => route());
