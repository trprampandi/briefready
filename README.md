# BriefReady

BriefReady is an AI-powered pre-development requirement analysis workspace for software development teams. Teams can organize projects, upload PDF or TXT requirement specifications, analyze them with Gemini AI to identify confirmed, unclear/ambiguous, missing, and conflicting requirements, and generate exportable final requirement analysis reports.

## Technology Stack

- **Frontend:** React 19, TypeScript, Tailwind CSS v4, Lucide React
- **Backend:** Node.js + Express (`server.ts`), Multer (PDF/TXT file upload), `unpdf` (PDF text extraction)
- **Database:** SQLite via `better-sqlite3` (persisted in `data/briefready.db`)
- **Authentication:** `crypto.scryptSync` password hashing with per-user salts and server-managed session tokens
- **AI Engine:** `@google/genai` (`gemini-4-hydrogen` with structured JSON schema output)

## Running Locally

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure environment variables**
   Copy `.env.example` to `.env` and set your Gemini API key:
   ```bash
   cp .env.example .env
   ```
   Required variables:
   - `GEMINI_API_KEY`: Your Gemini API key
   - `PORT`: Server port (defaults to `3000`)

   Required for Email OTP verification & password reset (Brevo SMTP):
   - `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`

3. **Start the development server**
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000` in your browser.

## Building & Deploying

1. **Type-check and build the frontend bundle**
   ```bash
   npm run lint
   npm run build
   ```
   This outputs the production React bundle to `dist/`.

2. **Run in production mode**
   ```bash
   NODE_ENV=production npm start
   ```
   `npm start` launches `node server.ts`, serving both the Express `/api/*` endpoints and the compiled `dist/` frontend on port `3000` (or `process.env.PORT`).

3. **Cloud Deployment Notes (Cloud Run / Railway / Render / Fly.io)**
   - Set `NODE_ENV=production` and `GEMINI_API_KEY` in your hosting provider's secrets/environment settings.
   - Mount a persistent volume at `/app/data` (or the `data/` directory) so the SQLite database (`data/briefready.db`) persists across container restarts.
