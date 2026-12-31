# Deployment and account-management notes

## Current project status
This ZIP contains the existing InterviewAI Pro application: React/Vite frontend, Express backend, Gemini integration (when configured), PDF resume parsing, interview question generation/evaluation, reports, and browser-local interview history.

**Important:** This version does not yet include user registration/login, a Supabase database, cloud-persisted interview history, or an owner-only admin dashboard. The existing README and code use localStorage for interview history. Do not advertise the current ZIP as a multi-user production service until those features are implemented and tested.

## Run locally (Windows)
1. Install Node.js 18+.
2. Extract the ZIP and open the `InterviewAI_Pro` folder in VS Code.
3. Run `npm install` and `npm run install:all`.
4. Copy `backend/.env.example` to `backend/.env` and add `GEMINI_API_KEY`.
5. Run `npm run dev` and open `http://localhost:5173`.

## Deployment outline
- Deploy `frontend` to Vercel. Set `VITE_API_URL` to the deployed backend URL ending in `/api`.
- Deploy `backend` as a separate Node.js service. Set `GEMINI_API_KEY`, `PORT`, and `FRONTEND_URL` (the exact Vercel origin).
- Do not put Gemini secrets in `VITE_*` variables or commit `.env` files.
- The included `frontend/vercel.json` supports client-side route fallback.

## Before enabling public accounts
Implement Supabase Auth, PostgreSQL tables for profiles/interviews/answers/reports, and Row Level Security policies. Create an admin role that can only be assigned through a trusted server-side process; never let public signup choose its own role. Keep the Supabase service-role key on the backend only. Test that two different users cannot read or modify each other's records.
