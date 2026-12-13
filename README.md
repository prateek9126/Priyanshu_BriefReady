# BriefReady

Paste a project request and get an editable draft brief. Each point is labelled Confirmed, Unclear or Missing, with a quote from the original text. The brief and checklist use only Confirmed details; everything else says "To be confirmed".

- **Frontend:** React + Vite (JavaScript, built with Node.js)
- **Backend:** Node.js + Express (REST API, Vercel serverless compatible)
- **AI (optional):** Groq, Google Gemini, or OpenAI API, called only from the backend. Without a key the app runs in rules-only mode.

## Project structure
```
api/
  index.js               Vercel serverless entry point wrapping the Express app
backend/   Node.js Express API
  src/category.js        the 9 decisions every request should settle (and question priority)
  src/ruleAnalyzer.js    regex rules: stated details and vague words, with exact quotes
  src/aiAnalyzer.js      optional AI call, output treated as untrusted
  src/analysisService.js QUOTE CHECK + adds Missing points + ranks questions
  src/app.js             Express routes (GET /api/health, POST /api/analyze), CORS, input limit, rate limit
  src/server.js          Local HTTP server entry point
  test/                  unit and API tests (node --test)
frontend/  React app
  src/App.jsx            landing page and layout
  src/BriefTool.jsx      paste box, highlight, filters, editable outputs, copy
  src/briefBuilder.js    builds brief/checklist/questions from Confirmed points only
package.json             Root npm workspaces & scripts (build, test, start)
vercel.json              Single-project Vercel build, /api rewrite, and SPA fallback
```

## How it works
1. User pastes a request; the frontend calls relative `POST /api/analyze`.
2. The backend gets findings from the AI (if a key is set) or from the rules.
3. **Quote check:** any point whose quote is not found in the original is removed. This is the guarantee that nothing "Confirmed" is invented.
4. Categories with no point become **Missing** ("To be confirmed").
5. Questions are created for every Unclear or Missing category, ordered High, Medium, Low.
6. The frontend shows the original text with highlights beside the points, and builds the editable brief, checklist and questions.

## Run it on your computer
Needs: Node 18+.

```
npm install              # installs both backend and frontend workspace dependencies
npm test                 # run backend unit & API tests
```

**Terminal 1: backend**
```
npm run start            # starts on http://localhost:8080
```
Optional AI mode (set `GROQ_API_KEY`, `GEMINI_API_KEY`, or `OPENAI_API_KEY` before running, or in `backend/.env`):
- Mac/Linux: `export GROQ_API_KEY=your-key`
- Windows PowerShell: `$env:GROQ_API_KEY="your-key"`

**Terminal 2: frontend**
```
npm run dev:frontend     # opens http://localhost:5173 (proxies /api -> localhost:8080)
```
Click "Example 1" then "Analyse request".

## Deploy on Vercel (single project & single domain)
1. Import the GitHub repository in Vercel with **Root Directory** set to `.` (repository root).
2. `vercel.json` configures:
   - **Install Command:** `npm install`
   - **Build Command:** `npm run build`
   - **Output Directory:** `frontend/dist`
   - **Rewrites:** `/api/*` → `/api` serverless function ([api/index.js](api/index.js)), and all client routes → `/index.html`.
3. Optional **Environment Variables** in Vercel Project Settings (no `VITE_API_URL` needed since the frontend uses relative `/api` URLs):
   - `GROQ_API_KEY` (or `GEMINI_API_KEY` / `OPENAI_API_KEY`) for AI mode.

Never commit API keys. Test the deployed link in a private window.
