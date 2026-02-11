# Seismic Cipher Clash

Memory card game with a global daily leaderboard API ready for Render.

## Run locally

```bash
npm start
```

Then open:

- `http://localhost:3000/` for landing page
- `http://localhost:3000/game` for game page

## Deploy on Vercel (quick first deploy)

This project is configured for Vercel static hosting via `vercel.json`.

### Option A: Vercel dashboard

1. Push this folder to GitHub.
2. Import the repo in Vercel.
3. Framework preset: `Other`.
4. Deploy (no build command required).

### Option B: Vercel CLI

```bash
npm i -g vercel
vercel
vercel --prod
```

Open:

- `/` for landing page
- `/game` for game page

Note:

- On Vercel static deploy, leaderboard falls back to browser local storage unless you add a managed DB/KV backend.

## Render deploy

Create a **Web Service** from this repo with:

- Runtime: `Node`
- Build Command: `npm install`
- Start Command: `npm start`

Recommended:

- Add a persistent disk mounted at `/opt/render/project/src/data`
- This keeps `data/scores.json` across restarts/deploys

## API

- `GET /api/scores?date=YYYY-MM-DD`
- `POST /api/scores`

POST body:

```json
{
  "name": "Player",
  "date": "2026-02-11",
  "time": 44,
  "moves": 17
}
```
