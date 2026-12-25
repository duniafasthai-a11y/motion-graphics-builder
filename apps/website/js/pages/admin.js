// apps/website/js/pages/admin.js
// Administrator Dashboard + AI Preset Maker Agent console.

import { API } from "../api.js";
import { t } from "/packages/shared-ui/i18n.js";

export async function renderAdminPage(container, ctx) {
  let activeTab = "presets";
  let currentUser = await API.me();

  const drawLogin = () => {
    container.innerHTML = `
      <div class="container" style="max-width:460px;padding-top:52px;">
        <div class="panel-card" style="display:flex;flex-direction:column;gap:14px;">
          <h1 style="margin:0;font-size:1.5rem;">🔐 Admin Sign In</h1>
          <p style="margin:0;color:var(--text-muted);font-size:0.88rem;">
            Sign in with your Administrator Email &amp; Password to review approvals, manage presets, and view logs.
          </p>
          <label class="field">Admin Email (Login ID)
            <input class="input" id="adm-email" type="email" value="admin@motioncraft.local" autocomplete="username" />
          </label>
          <label class="field">Password
            <input class="input" id="adm-pass" type="password" placeholder="Enter password" autocomplete="current-password" />
          </label>
          <button class="btn btn-primary" id="adm-login-btn">Sign In to Admin Dashboard</button>
          <div id="adm-login-err" style="color:#fda4af;font-size:0.84rem;"></div>
          <p style="margin:0;color:var(--text-muted);font-size:0.78rem;">
            Default local dev login: <code>admin@motioncraft.local</code> / <code>MotionAdmin@2026</code> (override with <code>MG_ADMIN_PASSWORD</code>).
          </p>
        </div>
      </div>
    `;
    const submit = async () => {
      const email = container.querySelector("#adm-email").value.trim();
      const pass = container.querySelector("#adm-pass").value;
      const errEl = container.querySelector("#adm-login-err");
      errEl.textContent = "";
      try {
        const res = await API.login(email, pass);
        if (res.user.role !== "admin") throw new Error("Admin access required.");
        currentUser = res.user;
        ctx.toast("Signed in as Administrator!", "success");
        await draw();
      } catch (err) {
        errEl.textContent = err.message;
      }
    };
    container.querySelector("#adm-login-btn").addEventListener("click", submit);
    container.querySelector("#adm-pass").addEventListener("keydown", (e) => { if (e.key === "Enter") submit(); });
  };

  if (!currentUser || currentUser.role !== "admin") {
    return drawLogin();
  }

  const draw = async () => {
    container.innerHTML = `
      <div class="container">
        <div class="page-head">
          <div>
            <h1 class="page-title">${t(ctx.lang, "admin_title")}</h1>
            <p class="page-sub">Signed in as <strong>${esc(currentUser.email)}</strong> • Manage approvals, presets, AI generation &amp; backups.</p>
          </div>
          <div style="display:flex;gap:8px;">
            <button class="btn btn-primary" id="adm-backup">💾 ${t(ctx.lang, "create_backup")}</button>
            <button class="btn btn-sm" id="adm-logout">Logout</button>
          </div>
        </div>

        <div class="tabs">
          ${[
            ["presets", "Presets & Approvals"],
            ["ai", "✨ AI Preset Maker"],
            ["categories", "Categories"],
            ["customers", "Customers"],
            ["backups", "Backups"],
            ["logs", "Agent Logs"],
            ["qa", "QA Report"]
          ].map(([k, lbl]) => `<button class="pill ${activeTab === k ? "active" : ""}" data-tab="${k}">${lbl}</button>`).join("")}
        </div>

        <div id="adm-body"><div class="panel-card">Loading...</div></div>
      </div>
    `;

    container.querySelector("#adm-logout").addEventListener("click", async () => {
      await API.logout();
      currentUser = null;
      ctx.toast("Logged out.", "info");
      drawLogin();
    });

    container.querySelector("#adm-backup").addEventListener("click", async () => {
      try {
        const res = await API.createBackup("admin-ui");
        ctx.toast(`Backup created: ${res.backup.filename}`, "success");
        if (activeTab === "backups") drawTab();
      } catch (e) { ctx.toast(e.message, "error"); }
    });

    container.querySelectorAll("[data-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeTab = btn.dataset.tab;
        container.querySelectorAll("[data-tab]").forEach((b) => b.classList.toggle("active", b === btn));
        drawTab();
      });
    });

    await drawTab();
  };

  const drawTab = async () => {
    const body = container.querySelector("#adm-body");
    try {
      if (activeTab === "presets") {
        const data = await API.presets({ status: "all" });
        body.innerHTML = `
          <div class="panel-card table-wrap">
            <table>
              <thead><tr><th>Preset</th><th>Category</th><th>Ratio</th><th>Version</th><th>Status</th><th>Actions</th></tr></thead>
              <tbody>
                ${data.presets.map((p) => `
                  <tr>
                    <td><strong>${esc(p.name.en)}</strong><br/><span style="color:var(--text-muted);font-size:0.78rem">${esc(p.name.hi)} • ${esc(p.id)}</span></td>
                    <td>${esc(p.category)}</td>
                    <td>${esc(p.aspectRatio)}</td>
                    <td>v${esc(p.version)}</td>
                    <td><span class="status-badge status-${esc(p.status)}">${esc(p.status)}</span></td>
                    <td style="display:flex;gap:5px;flex-wrap:wrap;">
                      <a class="btn btn-xs" href="#/preview/${encodeURIComponent(p.id)}">Preview</a>
                      <a class="btn btn-xs" href="#/editor/${encodeURIComponent(p.id)}">Edit</a>
                      ${p.status !== "published" ? `<button class="btn btn-xs btn-success" data-st="published" data-id="${esc(p.id)}">${t(ctx.lang, "approve")}</button>` : `<button class="btn btn-xs" data-st="pending_review" data-id="${esc(p.id)}">${t(ctx.lang, "unpublish")}</button>`}
                      ${p.status !== "rejected" ? `<button class="btn btn-xs btn-danger" data-st="rejected" data-id="${esc(p.id)}">${t(ctx.lang, "reject")}</button>` : ""}
                    </td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        `;
        body.querySelectorAll("[data-st]").forEach((btn) => {
          btn.addEventListener("click", async () => {
            await API.setPresetStatus(btn.dataset.id, btn.dataset.st);
            ctx.toast(`${btn.dataset.id} -> ${btn.dataset.st}`, "success");
            drawTab();
          });
        });
      } else if (activeTab === "ai") {
        const aiStatus = await API.aiStatus();
        body.innerHTML = `
          <div class="panel-card">
            <h3 style="margin-top:0;">✨ AI Preset Maker Agent</h3>
            <p style="color:var(--text-muted);font-size:0.9rem;">${t(ctx.lang, "ai_notice")}</p>
            <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:14px;">
              <span class="status-badge status-published">Offline Compiler: Active (₹0 / Free)</span>
              <span class="status-badge ${aiStatus.externalProviders.gemini.configured ? "status-published" : "status-pending_review"}">Gemini API: ${aiStatus.externalProviders.gemini.configured ? "Configured" : "Not Configured"}</span>
              <span class="status-badge ${aiStatus.externalProviders.openai.configured ? "status-published" : "status-pending_review"}">OpenAI API: ${aiStatus.externalProviders.openai.configured ? "Configured" : "Not Configured"}</span>
            </div>
            <label class="field" style="margin-bottom:10px;">Custom Title (optional)
              <input class="input" id="ai-title" placeholder="e.g. Royal Jaipur Wedding" />
            </label>
            <label class="field" style="margin-bottom:10px;">Natural Language Prompt (English or हिंदी)
              <textarea class="textarea" id="ai-prompt" rows="3" placeholder="Create a premium royal Indian wedding template with golden floral animations, two photo placeholders and animated Hindi wedding invitation text."></textarea>
            </label>
            <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;">
              <select class="select" id="ai-mode" style="width:240px;">
                <option value="offline">Offline Declarative Compiler (Free)</option>
                <option value="external">External LLM API (requires API key)</option>
              </select>
              <button class="btn btn-primary" id="ai-run">Generate Validated Draft</button>
            </div>
            <div id="ai-output" style="margin-top:16px;"></div>
          </div>
        `;
        body.querySelector("#ai-run").addEventListener("click", async () => {
          const out = body.querySelector("#ai-output");
          const prompt = body.querySelector("#ai-prompt").value.trim();
          const mode = body.querySelector("#ai-mode").value;
          const title = body.querySelector("#ai-title").value.trim();
          if (!prompt) return ctx.toast("Please enter a template description.", "error");
          out.innerHTML = `<div class="panel-card">Analyzing &amp; validating template schema...</div>`;
          try {
            const res = await API.aiGenerate(prompt, mode, title);
            out.innerHTML = `
              <div class="panel-card" style="border-color:var(--success);">
                <h4 style="margin:0 0 8px;">✅ Draft Created &amp; Queued for Approval: ${esc(res.template.name.en)}</h4>
                <p style="font-size:0.85rem;color:var(--text-muted);margin:0 0 10px;">
                  ID: <code>${esc(res.template.id)}</code> • Category: ${esc(res.analysis.detectedCategory)} •
                  Ratio: ${esc(res.analysis.detectedAspectRatio)} • Photos: ${res.analysis.photoPlaceholders} •
                  Status: <span class="status-badge status-pending_review">pending_review</span>
                </p>
                <div style="display:flex;gap:8px;flex-wrap:wrap;">
                  <a class="btn btn-sm" href="#/preview/${encodeURIComponent(res.template.id)}">Preview Draft</a>
                  <a class="btn btn-sm" href="#/editor/${encodeURIComponent(res.template.id)}">Open in Editor</a>
                  <button class="btn btn-sm btn-success" id="ai-approve">${t(ctx.lang, "approve")}</button>
                </div>
              </div>
            `;
            out.querySelector("#ai-approve")?.addEventListener("click", async () => {
              await API.setPresetStatus(res.template.id, "published");
              ctx.toast("AI preset approved and published!", "success");
            });
          } catch (err) {
            out.innerHTML = `<div class="panel-card" style="border-color:var(--danger);color:#fda4af;">${esc(err.message)}</div>`;
          }
        });
      } else if (activeTab === "categories") {
        const data = await API.categories();
        body.innerHTML = `
          <div class="panel-card">
            <h3 style="margin-top:0;">Add / Update Category</h3>
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:8px;margin-bottom:16px;">
              <input class="input" id="cat-id" placeholder="slug (e.g. festival)" />
              <input class="input" id="cat-en" placeholder="English Name" />
              <input class="input" id="cat-hi" placeholder="हिंदी नाम" />
              <input class="input" id="cat-icon" placeholder="Icon" value="🎉" />
              <button class="btn btn-primary" id="cat-save">Save Category</button>
            </div>
            <table>
              <thead><tr><th>Icon</th><th>ID</th><th>English</th><th>Hindi</th></tr></thead>
              <tbody>
                ${data.categories.map((c) => `<tr><td>${esc(c.icon)}</td><td><code>${esc(c.id)}</code></td><td>${esc(c.name_en)}</td><td>${esc(c.name_hi)}</td></tr>`).join("")}
              </tbody>
            </table>
          </div>
        `;
        body.querySelector("#cat-save").addEventListener("click", async () => {
          try {
            await API.saveCategory({
              id: body.querySelector("#cat-id").value.trim(),
              nameEn: body.querySelector("#cat-en").value.trim(),
              nameHi: body.querySelector("#cat-hi").value.trim(),
              icon: body.querySelector("#cat-icon").value.trim() || "✨"
            });
            ctx.toast("Category saved!", "success");
            drawTab();
          } catch (e) { ctx.toast(e.message, "error"); }
        });
      } else if (activeTab === "customers") {
        const data = await API.customers();
        body.innerHTML = `
          <div class="panel-card table-wrap">
            <table>
              <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Lang</th><th>Created</th></tr></thead>
              <tbody>${data.customers.map((u) => `<tr><td>${esc(u.name)}</td><td>${esc(u.email)}</td><td>${esc(u.role)}</td><td>${esc(u.lang)}</td><td>${esc(u.created_at)}</td></tr>`).join("")}</tbody>
            </table>
          </div>
        `;
      } else if (activeTab === "backups") {
        const data = await API.backups();
        body.innerHTML = `
          <div class="panel-card table-wrap">
            <h3 style="margin-top:0;">Backup Archives</h3>
            ${data.backups.length === 0 ? `<p style="color:var(--text-muted)">No backups yet. Click "Create Backup Now" above.</p>` : `
              <table>
                <thead><tr><th>Archive</th><th>Size</th><th>Modified</th></tr></thead>
                <tbody>${data.backups.map((b) => `<tr><td><code>${esc(b.filename)}</code></td><td>${(b.sizeBytes / 1024).toFixed(1)} KB</td><td>${esc(b.modifiedAt)}</td></tr>`).join("")}</tbody>
              </table>
            `}
          </div>
        `;
      } else if (activeTab === "logs") {
        const data = await API.logs();
        body.innerHTML = `
          <div class="panel-card table-wrap">
            <table>
              <thead><tr><th>Time</th><th>Agent</th><th>Action</th><th>Status</th><th>Detail</th></tr></thead>
              <tbody>${data.logs.map((l) => `<tr><td>${esc(l.created_at)}</td><td><code>${esc(l.agent)}</code></td><td>${esc(l.action)}</td><td><span class="status-badge ${l.status === "success" ? "status-published" : "status-pending_review"}">${esc(l.status)}</span></td><td>${esc(l.detail)}</td></tr>`).join("")}</tbody>
            </table>
          </div>
        `;
      } else if (activeTab === "qa") {
        const data = await API.qaReport();
        body.innerHTML = `<div class="panel-card"><pre style="white-space:pre-wrap;font-size:0.84rem;line-height:1.5;margin:0;">${esc(data.markdown)}</pre></div>`;
      }
    } catch (err) {
      body.innerHTML = `<div class="panel-card" style="color:#fda4af;">Failed to load admin data: ${esc(err.message)}</div>`;
    }
  };

  await draw();
}

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
}
