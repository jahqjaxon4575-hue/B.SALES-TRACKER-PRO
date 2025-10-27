# SalesTracker Pro — Vercel One-Click Repo

This repository is GitHub-ready and configured to deploy to **Vercel** automatically when pushed to `main`.

## What it contains
- `frontend/` — Dark-themed PWA (static files).
- `api/` — Node serverless handler (Express-like) using SQLite for persistence.
- `vercel.json` — Routes and builds configuration.
- `.github/workflows/deploy.yml` — GitHub Actions workflow that calls Vercel Action to deploy on pushes to `main`.

## Quick start (local)
1. Install Node.js and Vercel CLI (optional for local dev):
   ```bash
   npm install -g vercel
   ```
2. Run locally (requires Vercel CLI):
   ```bash
   vercel dev
   ```

## Deploy to Vercel (one-click)
1. Create a new GitHub repository and push this project to it:
   ```bash
   git init
   git add .
   git commit -m "Initial commit - SalesTracker Vercel full"
   git branch -M main
   git remote add origin https://github.com/<your-username>/sales-tracker-vercel-full.git
   git push -u origin main
   ```
2. Go to https://vercel.com and **Import Project** → select your GitHub repo.
3. In Vercel project settings, set Environment Variables:
   - `JWT_SECRET` = a strong random string
4. After import, Vercel will build and deploy both frontend and api. The app will be available at your Vercel domain.

## GitHub Actions automatic deploy
This repo includes a GitHub Actions workflow that triggers the Vercel Action on pushes to `main`. To enable it, add the following secrets to your GitHub repo:
- `VERCEL_TOKEN`
- `VERCEL_ORG_ID`
- `VERCEL_PROJECT_ID`

(Instructions to get these from Vercel dashboard are in Vercel docs.)

## Notes & Production
- SQLite file will be created in the Vercel function runtime and may be ephemeral. For production use, migrate to a managed DB (Postgres / MySQL) and update `api/index.js` accordingly.
- Change `JWT_SECRET` before going to production.
- Seed admin user is created automatically when DB is empty: **admin / adminpass**.
