# DEPLOYMENT.md — Production Build, Hosting & Recovery Guide

## Approval Gate (Step 17)
**Public hosting / paid plans require explicit Administrator approval.**  
Local verified server is running at `http://127.0.0.1:8787`.

## Environment Check
No hosting or tunnel CLI (`cloudflared`, `ngrok`, `vercel`, `netlify`, `railway`, `flyctl`, `docker`, `gh`) is currently installed on this PC.

## Ready-to-Deploy Production Files (Included)
- `Dockerfile` — Zero-dependency `python:3.12-slim` production container
- `render.yaml` — One-click **Render** free-tier Blueprint with `/api/health` check
- `Procfile` — **Railway / Heroku** startup command
- `.dockerignore` — Keeps secrets, caches, and backups out of images
- `.env.example` — Environment configuration template (`MG_HOST`, `PORT`, `MG_DB_PATH`)

## 3 Ways to Go Live

### Option A: Render (Free HTTPS Public URL — Recommended)
1. Push `motion-graphics-builder/` to a GitHub repository.
2. Open [https://render.com](https://render.com) → **New → Blueprint** → select your repo.
3. Render detects `render.yaml` + `Dockerfile` automatically and deploys your HTTPS website + REST API.
4. Verify `https://<your-app>.onrender.com/api/health` returns `{"status": "ok"}`.

### Option B: Railway
1. Connect your GitHub repo on [https://railway.app](https://railway.app).
2. Railway uses `Dockerfile` or `Procfile` automatically and binds `PORT`.
3. Add a persistent volume mounted to `/app/backend/data` so saved projects persist across redeploys.

### Option C: Instant Temporary Share Link (Cloudflare Quick Tunnel)
If you want a quick temporary HTTPS URL directly from this Windows PC:
```powershell
winget install Cloudflare.cloudflared
cloudflared tunnel --url http://127.0.0.1:8787
```

## Backup & Recovery
```powershell
python scripts/backup.py daily
python scripts/restore.py <archive.zip>
```
