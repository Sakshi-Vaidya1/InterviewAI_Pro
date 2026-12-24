# InterviewAI — Complete Full-Stack Project

A full-stack AI mock-interview platform based on the supplied reference website. The project starts at the landing/home page and includes the complete flow: landing page → eight-step candidate setup → interview chat → per-answer feedback → performance report → completion page, plus interview history.

## Stack
- Frontend: React 18, Vite, Lucide, Chart.js
- Backend: Node.js, Express
- AI: Google Gemini API (optional; transparent demo mode is available without a key)
- Resume: PDF text extraction on the backend

## Requirements
- Node.js 18 or newer
- npm
- Gemini API key for live AI generation and evaluation (optional)

## Setup (Windows / VS Code)
1. Extract this ZIP.
2. Open the `InterviewAI_Pro` folder in VS Code.
3. Open Terminal in that folder and run:

```bash
npm install
npm run install:all
```

4. Copy `backend/.env.example` to `backend/.env` (the example file itself is not loaded). Put your Gemini key in `backend/.env`, not in the frontend or `.env.example`:

```env
GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=gemini-3.8-flash
PORT=5000
FRONTEND_URL=http://localhost:5173
```

5. Save the file, then start (or restart) the backend and frontend together: `npm run dev`. The backend reads `.env` at startup.
6. Open **http://localhost:5173** and refresh the page after configuring the key. The home page is the first screen.

## Main features
- Dark neon landing page with hero, company strip, feature cards, workflow steps, and start-interview CTAs
- Eight-step profile wizard (personal, education, experience, target role, skills, projects, difficulty, duration)
- PDF resume upload and extraction
- Personalized interview question generation
- Interview chat with follow-up questions and coding response area
- Per-answer scoring, strengths, improvement suggestions, and sample answer
- Final report with competency radar chart
- Completion screen and browser-based interview history
- Responsive desktop/mobile layout

## API routes
- `GET /api/health`
- `POST /api/resume/parse` (multipart field `resume`)
- `POST /api/interview/start`
- `POST /api/interview/evaluate`
- `POST /api/interview/next`

## Demo mode and limitations
Without `GEMINI_API_KEY`, the interview cannot start or evaluate answers; the API explains how to configure the key instead of presenting canned questions or fake scores as AI. If Gemini is configured but a request fails, the API reports an error. You can set `GEMINI_MODEL` to another model available to your API key. Submitted code is reviewed as text and is not executed. Interview history is stored in browser localStorage; no MongoDB/database or authentication is configured in this version.

For deployment, configure the backend and frontend separately and set `VITE_API_URL` in the frontend environment to the deployed backend API base URL. Never expose your Gemini key in frontend variables or commit `.env`.
