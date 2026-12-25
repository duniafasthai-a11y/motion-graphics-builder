// apps/website/js/api.js
// Dual-mode API client:
// - Uses live SQLite REST API (`/api/*`) when running on Python/Docker/Render backend.
// - Automatically falls back to Static + localStorage mode on Netlify / static hosting
//   so all 20 presets, Editor, Projects, Export/Import, Admin Approvals & AI Preset Maker work 100% live!

const LS_KEY = "mg_static_store_v1";
const TOKEN_KEY = "mg_auth_token";
let backendMode = null; // "api" | "static"

function getAuthHeader() {
  const tok = sessionStorage.getItem(TOKEN_KEY) || "";
  return tok ? { Authorization: `Bearer ${tok}` } : {};
}

async function detectMode() {
  if (backendMode) return backendMode;
  try {
    const r = await fetch("/api/health", { cache: "no-store" });
    const ct = r.headers.get("content-type") || "";
    if (r.ok && ct.includes("application/json")) {
      const data = await r.json();
      if (data && data.status === "ok") {
        backendMode = "api";
        return "api";
      }
    }
  } catch { /* static host */ }
  backendMode = "static";
  return "static";
}

function readStore() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return {
    projects: [],
    customPresets: {},
    statuses: {},
    categories: [
      { id: "birthday", name_en: "Birthday", name_hi: "जन्मदिन", icon: "🎂", color: "#f59e0b", sort_order: 1 },
      { id: "wedding", name_en: "Wedding", name_hi: "शादी", icon: "🪷", color: "#e11d48", sort_order: 2 },
      { id: "anniversary", name_en: "Anniversary & Engagement", name_hi: "सालगिरह और सगाई", icon: "💍", color: "#ec4899", sort_order: 3 },
      { id: "picnic", name_en: "Picnic & Travel", name_hi: "पिकनिक और ट्रैवल", icon: "🧭", color: "#0ea5e9", sort_order: 4 }
    ],
    customers: [{ id: "cust-1", name: "Guest Creator", email: "customer@local", role: "customer", lang: "hi", created_at: new Date().toISOString() }],
    logs: [{ id: 1, agent: "static-runtime", action: "boot", status: "success", detail: "Running in Netlify static + localStorage mode (all 20 presets loaded).", created_at: new Date().toISOString() }]
  };
}

function writeStore(st) {
  localStorage.setItem(LS_KEY, JSON.stringify(st));
}

let cachedIndex = null;
const cachedPresetMap = new Map();

async function loadStaticIndex() {
  if (cachedIndex) return cachedIndex;
  const r = await fetch("/presets/index.json");
  cachedIndex = await r.json();
  return cachedIndex;
}

async function loadStaticPreset(id) {
  const st = readStore();
  if (st.customPresets[id]) return st.customPresets[id];
  if (cachedPresetMap.has(id)) return cachedPresetMap.get(id);
  const idx = await loadStaticIndex();
  const entry = (idx.presets || []).find((p) => p.id === id);
  if (!entry) throw new Error(`Preset "${id}" not found`);
  const r = await fetch(`/${entry.path}`);
  const tpl = await r.json();
  cachedPresetMap.set(id, tpl);
  return tpl;
}

function compileOfflineAiPrompt(prompt, title) {
  const low = (prompt || "").toLowerCase();
  const useHindi = /hindi|हिंदी|हिन्दी|भारतीय|शादी|जन्मदिन|सालगिरह|निमंत्रण/.test(low) || /[\u0900-\u097f]/.test(prompt);
  const category = /birthday|जन्मदिन|balloon|cake/.test(low) ? "birthday"
    : /anniversary|सालगिरह|engagement|सगाई|diamond|ring|heart|rose/.test(low) ? "anniversary"
    : /travel|picnic|ट्रैवल|पिकनिक|polaroid|mountain/.test(low) ? "picnic" : "wedding";
  const aspect = /9:16|reel|vertical|story/.test(low) ? "9:16"
    : /1:1|square/.test(low) ? "1:1"
    : /4:5|social|instagram/.test(low) ? "4:5" : "16:9";
  const dims = { "16:9": { width: 1280, height: 720 }, "9:16": { width: 720, height: 1280 }, "1:1": { width: 1080, height: 1080 }, "4:5": { width: 864, height: 1080 } }[aspect];
  const photoCount = /two photo|2 photo|दो फ़ोटो|दो फोटो|couple photo/.test(low) ? 2 : /no photo|बिना फोटो/.test(low) ? 0 : 1;
  const royal = /royal|gold|golden|शाही|गोल्डन|maroon/.test(low);
  const colors = royal ? ["#7f1d1d", "#450a0a", "#1f0404"] : category === "birthday" ? ["#1e1b4b", "#4c1d95", "#0f172a"] : category === "picnic" ? ["#0c4a6e", "#0369a1", "#0f172a"] : ["#881337", "#be123c", "#4c0519"];
  const accent = royal ? "#f5c451" : "#fde047";
  const id = `${category}-ai-${Date.now().toString(36)}`;
  const layers = [
    { id: "orn_frame", name: "Decorative Frame", type: "ornament", ornamentType: "wedding_frame", visible: true, locked: false, editable: true, x: dims.width / 2, y: dims.height / 2, width: dims.width * 0.9, height: dims.height * 0.86, rotation: 0, scaleX: 1, scaleY: 1, opacity: 0.9, color: accent, secondaryColor: "#fde68a", entrance: { type: "curtainReveal", durationMs: 900, delayMs: 60, easing: "easeOutCubic" }, exit: { type: "fade", durationMs: 500, easing: "easeInOutCubic" }, keyframes: [] }
  ];
  if (photoCount === 2) {
    layers.push(
      { id: "img_1", name: "Photo 1", type: "image", visible: true, locked: false, editable: true, x: dims.width * 0.22, y: dims.height * 0.52, width: dims.width * 0.22, height: dims.height * 0.44, rotation: 0, scaleX: 1, scaleY: 1, opacity: 1, src: "", placeholderLabel: "Photo 1", mask: "arch", radius: 22, borderColor: accent, borderWidth: 6, entrance: { type: "slideRight", durationMs: 900, delayMs: 300, easing: "easeOutBack" }, exit: { type: "fade", durationMs: 500, easing: "easeInOutCubic" }, keyframes: [] },
      { id: "img_2", name: "Photo 2", type: "image", visible: true, locked: false, editable: true, x: dims.width * 0.78, y: dims.height * 0.52, width: dims.width * 0.22, height: dims.height * 0.44, rotation: 0, scaleX: 1, scaleY: 1, opacity: 1, src: "", placeholderLabel: "Photo 2", mask: "arch", radius: 22, borderColor: accent, borderWidth: 6, entrance: { type: "slideLeft", durationMs: 900, delayMs: 300, easing: "easeOutBack" }, exit: { type: "fade", durationMs: 500, easing: "easeInOutCubic" }, keyframes: [] }
    );
  } else if (photoCount === 1) {
    layers.push({ id: "img_1", name: "Photo 1", type: "image", visible: true, locked: false, editable: true, x: dims.width * 0.28, y: dims.height * 0.5, width: dims.width * 0.3, height: dims.height * 0.46, rotation: 0, scaleX: 1, scaleY: 1, opacity: 1, src: "", placeholderLabel: "Add Photo", mask: "rounded", radius: 22, borderColor: accent, borderWidth: 6, entrance: { type: "zoomIn", durationMs: 900, delayMs: 300, easing: "easeOutBack" }, exit: { type: "fade", durationMs: 500, easing: "easeInOutCubic" }, keyframes: [] });
  }
  layers.push(
    { id: "txt_main", name: "Main Title", type: "text", visible: true, locked: false, editable: true, x: photoCount === 1 ? dims.width * 0.68 : dims.width / 2, y: dims.height * 0.42, width: dims.width * 0.46, height: 110, rotation: 0, scaleX: 1, scaleY: 1, opacity: 1, text: category === "wedding" ? "राहुल  संग  नेहा" : title || "Happy Celebration", fontFamily: '"Noto Sans Devanagari", "Segoe UI", sans-serif', fontSize: 54, fontWeight: 800, color: "#fffbeb", align: "center", lineHeight: 1.25, entrance: { type: "zoomIn", durationMs: 900, delayMs: 450, easing: "easeOutBack" }, exit: { type: "fade", durationMs: 500, easing: "easeInOutCubic" }, keyframes: [] },
    { id: "txt_sub", name: "Subtitle", type: "text", visible: true, locked: false, editable: true, x: photoCount === 1 ? dims.width * 0.68 : dims.width / 2, y: dims.height * 0.58, width: dims.width * 0.46, height: 80, rotation: 0, scaleX: 1, scaleY: 1, opacity: 1, text: useHindi ? "सपरिवार सादर आमंत्रित हैं" : "Made with MotionCraft Builder", fontFamily: '"Noto Sans Devanagari", "Segoe UI", sans-serif', fontSize: 28, fontWeight: 600, color: "#fde68a", align: "center", lineHeight: 1.3, entrance: { type: "slideUp", durationMs: 800, delayMs: 700, easing: "easeOutCubic" }, exit: { type: "fade", durationMs: 500, easing: "easeInOutCubic" }, keyframes: [] }
  );
  const now = new Date().toISOString();
  const tpl = {
    schemaVersion: "1.0.0", id,
    name: { en: title || `AI ${category} Template`, hi: title || "कस्टम AI टेम्पलेट" },
    category, aspectRatio: aspect, dimensions: dims, durationMs: 9000, fps: 30, loop: true,
    background: { type: "radial", colors, angle: 135, motif: royal ? "mandala" : "bokeh", motifColor: accent, motifOpacity: 0.14 },
    particles: { enabled: true, type: category === "wedding" ? "marigold" : "sparkles", color: accent, secondaryColor: "#fde68a", count: 44, maxLowEndCount: 16, speed: 0.8, size: 12, opacity: 0.85 },
    layers, assets: [], preview: { accentColor: accent, styleTag: "AI Browser Compiler", thumbnailSeed: Date.now() % 9000 },
    metadata: { version: "1.0.0", status: "pending_review", author: "AI Preset Maker (Offline Browser Compiler)", description: { en: prompt, hi: prompt }, tags: ["ai-generated", category], createdAt: now, updatedAt: now }
  };
  return { ok: true, mode: "offline_browser_compiler", configured: true, approvalRequired: true, analysis: { detectedCategory: category, detectedAspectRatio: aspect, photoPlaceholders: photoCount, hindiEnabled: useHindi }, template: tpl };
}

async function req(url, options = {}) {
  const resp = await fetch(url, {
    headers: { "Content-Type": "application/json", ...getAuthHeader(), ...(options.headers || {}) },
    ...options
  });
  let data = null;
  try { data = await resp.json(); } catch { data = { error: `Unexpected server response (${resp.status})` }; }
  if (!resp.ok) {
    const err = new Error(data?.error || `HTTP ${resp.status}`);
    err.data = data; err.status = resp.status;
    throw err;
  }
  return data;
}

export const API = {
  async login(email, password) {
    if ((await detectMode()) === "api") {
      const res = await req("/api/auth/login", { method: "POST", body: JSON.stringify({ email, password }) });
      if (res.token) sessionStorage.setItem(TOKEN_KEY, res.token);
      return res;
    }
    if (email.trim().toLowerCase() === "admin@motioncraft.local" && password === "MotionAdmin@2026") {
      const tok = `static-admin-${Date.now().toString(36)}`;
      sessionStorage.setItem(TOKEN_KEY, tok);
      return { ok: true, token: tok, user: { name: "Administrator (Static Mode)", email, role: "admin" } };
    }
    throw new Error("Invalid email or password.");
  },
  async register(name, email, password, lang = "en") {
    if ((await detectMode()) === "api") {
      const res = await req("/api/auth/register", { method: "POST", body: JSON.stringify({ name, email, password, lang }) });
      if (res.token) sessionStorage.setItem(TOKEN_KEY, res.token);
      return res;
    }
    const tok = `static-cust-${Date.now().toString(36)}`;
    sessionStorage.setItem(TOKEN_KEY, tok);
    return { ok: true, token: tok, user: { name, email, role: "customer" } };
  },
  async me() {
    const tok = sessionStorage.getItem(TOKEN_KEY);
    if (!tok) return null;
    if ((await detectMode()) === "api") {
      try { return (await req("/api/auth/me")).user; } catch { sessionStorage.removeItem(TOKEN_KEY); return null; }
    }
    return { name: "Administrator (Static Mode)", email: "admin@motioncraft.local", role: tok.startsWith("static-admin-") ? "admin" : "customer" };
  },
  async logout() {
    if ((await detectMode()) === "api") {
      try { await req("/api/auth/logout", { method: "POST" }); } catch {}
    }
    sessionStorage.removeItem(TOKEN_KEY);
  },
  async submitForApproval(template, title = "") {
    const copy = JSON.parse(JSON.stringify(template));
    const newId = `${copy.category || "wedding"}-sub-${Date.now().toString(36)}`;
    copy.id = newId;
    if (title) copy.name = { ...(copy.name || {}), en: title, hi: title };
    copy.metadata = { ...(copy.metadata || {}), status: "pending_review", updatedAt: new Date().toISOString() };
    if ((await detectMode()) === "api") {
      return req("/api/presets", { method: "POST", body: JSON.stringify({ template: copy, status: "pending_review", note: "Submitted from Visual Editor for admin approval" }) });
    }
    const st = readStore();
    st.customPresets[newId] = copy;
    st.statuses[newId] = "pending_review";
    st.logs.unshift({ id: Date.now(), agent: "customer-editor", action: "submit_for_approval", status: "success", detail: `Submitted ${newId} for review.`, created_at: new Date().toISOString() });
    writeStore(st);
    return { ok: true, id: newId, status: "pending_review" };
  },
  async health() {
    if ((await detectMode()) === "api") return req("/api/health");
    const idx = await loadStaticIndex();
    const st = readStore();
    return { status: "ok", database: "browser-localStorage (Netlify Static Mode)", presetsCount: (idx.presets?.length || 0) + Object.keys(st.customPresets).length, projectsCount: st.projects.length, timestamp: new Date().toISOString() };
  },
  async categories() {
    if ((await detectMode()) === "api") return req("/api/categories");
    return { categories: readStore().categories };
  },
  async saveCategory(cat) {
    if ((await detectMode()) === "api") return req("/api/categories", { method: "POST", body: JSON.stringify(cat) });
    const st = readStore();
    st.categories = st.categories.filter((c) => c.id !== cat.id);
    st.categories.push({ id: cat.id, name_en: cat.nameEn, name_hi: cat.nameHi || cat.nameEn, icon: cat.icon || "✨", color: "#6366f1", sort_order: 99 });
    writeStore(st);
    return { ok: true, id: cat.id };
  },
  async presets(params = {}) {
    if ((await detectMode()) === "api") {
      const qs = new URLSearchParams(params).toString();
      return req(`/api/presets${qs ? "?" + qs : ""}`);
    }
    const idx = await loadStaticIndex();
    const st = readStore();
    const wantStatus = params.status || "published";
    const wantCat = params.category || "all";
    const includeFull = params.full === "1";
    const merged = [
      ...(idx.presets || []).map((p) => ({ ...p, status: st.statuses[p.id] || p.status || "published", version: "1.0.0" })),
      ...Object.values(st.customPresets).map((t) => ({
        id: t.id, name: t.name, category: t.category, aspectRatio: t.aspectRatio,
        status: st.statuses[t.id] || t.metadata?.status || "pending_review", version: t.metadata?.version || "1.0.0",
        durationMs: t.durationMs, accentColor: t.preview?.accentColor || "#f59e0b", styleTag: t.preview?.styleTag || "AI Draft",
        template: t
      }))
    ].filter((p) => (wantCat === "all" || p.category === wantCat) && (wantStatus === "all" || p.status === wantStatus));

    if (includeFull) {
      await Promise.all(merged.map(async (p) => { if (!p.template) p.template = await loadStaticPreset(p.id); }));
    }
    return { presets: merged, count: merged.length };
  },
  async preset(id) {
    if ((await detectMode()) === "api") return req(`/api/presets/${encodeURIComponent(id)}`);
    const st = readStore();
    const tpl = await loadStaticPreset(id);
    return { preset: tpl, status: st.statuses[id] || tpl.metadata?.status || "published", version: tpl.metadata?.version || "1.0.0" };
  },
  async setPresetStatus(id, status) {
    if ((await detectMode()) === "api") return req(`/api/presets/${encodeURIComponent(id)}/status`, { method: "POST", body: JSON.stringify({ status }) });
    const st = readStore();
    st.statuses[id] = status;
    st.logs.unshift({ id: Date.now(), agent: "administrator", action: "change_preset_status", status: "success", detail: `${id} -> ${status}`, created_at: new Date().toISOString() });
    writeStore(st);
    return { ok: true, id, status };
  },
  async projects(savedOnly = false) {
    if ((await detectMode()) === "api") return req(`/api/projects?saved=${savedOnly ? "1" : "0"}`);
    const st = readStore();
    return { projects: savedOnly ? st.projects.filter((p) => p.isSavedTemplate) : st.projects };
  },
  async project(id) {
    if ((await detectMode()) === "api") return req(`/api/projects/${encodeURIComponent(id)}`);
    const pr = readStore().projects.find((p) => p.id === id);
    if (!pr) throw new Error("Project not found");
    return { project: pr };
  },
  async saveProject(payload) {
    if ((await detectMode()) === "api") return req("/api/projects", { method: "POST", body: JSON.stringify(payload) });
    const st = readStore();
    const id = payload.id || `proj-${Date.now().toString(36)}`;
    const entry = { id, title: payload.title || "Untitled", basePresetId: payload.basePresetId, category: payload.template.category, aspectRatio: payload.template.aspectRatio, isSavedTemplate: Boolean(payload.isSavedTemplate), template: payload.template, updatedAt: new Date().toISOString() };
    st.projects = [entry, ...st.projects.filter((p) => p.id !== id)];
    writeStore(st);
    return { ok: true, id, title: entry.title, updatedAt: entry.updatedAt };
  },
  async deleteProject(id) {
    if ((await detectMode()) === "api") return req(`/api/projects/${encodeURIComponent(id)}`, { method: "DELETE" });
    const st = readStore();
    st.projects = st.projects.filter((p) => p.id !== id);
    writeStore(st);
    return { ok: true, deleted: id };
  },
  async customers() {
    if ((await detectMode()) === "api") return req("/api/customers");
    return { customers: readStore().customers };
  },
  async saveCustomer(c) {
    if ((await detectMode()) === "api") return req("/api/customers", { method: "POST", body: JSON.stringify(c) });
    const st = readStore();
    st.customers = [{ id: `cust-${Date.now().toString(36)}`, name: c.name, email: c.email, role: "customer", lang: c.lang, created_at: new Date().toISOString() }, ...st.customers.filter((x) => x.email !== c.email)];
    writeStore(st);
    return { ok: true };
  },
  async aiStatus() {
    if ((await detectMode()) === "api") return req("/api/ai/status");
    return { offlineCompiler: { available: true, cost: "Free (in-browser)" }, externalProviders: { gemini: { configured: false }, openai: { configured: false } } };
  },
  async aiGenerate(prompt, mode = "offline", title = "") {
    if ((await detectMode()) === "api") return req("/api/ai/generate", { method: "POST", body: JSON.stringify({ prompt, mode, title }) });
    if (mode === "external") throw new Error("External AI API requires a server backend with GEMINI_API_KEY / OPENAI_API_KEY. Use Offline Declarative Compiler.");
    const res = compileOfflineAiPrompt(prompt, title);
    const st = readStore();
    st.customPresets[res.template.id] = res.template;
    st.statuses[res.template.id] = "pending_review";
    st.logs.unshift({ id: Date.now(), agent: "ai-preset-maker", action: "generate_preset", status: "success", detail: `Draft ${res.template.id} created.`, created_at: new Date().toISOString() });
    writeStore(st);
    return res;
  },
  async logs() {
    if ((await detectMode()) === "api") return req("/api/admin/logs");
    return { logs: readStore().logs };
  },
  async backups() {
    if ((await detectMode()) === "api") return req("/api/admin/backups");
    return { backups: [] };
  },
  async createBackup(label = "admin") {
    if ((await detectMode()) === "api") return req("/api/admin/backups", { method: "POST", body: JSON.stringify({ label }) });
    const blob = new Blob([localStorage.getItem(LS_KEY) || "{}"], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `motioncraft-backup-${Date.now()}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 500);
    return { ok: true, backup: { filename: a.download } };
  },
  async qaReport() {
    if ((await detectMode()) === "api") return req("/api/admin/qa-report");
    try {
      const r = await fetch("/reports/QA_REPORT.md");
      return { markdown: await r.text() };
    } catch { return { markdown: "Static mode — QA report available in GitHub Actions artifacts." }; }
  }
};
