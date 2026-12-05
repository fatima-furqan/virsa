# Virsa — Pakistani Cultural Heritage Archive

Virsa preserves everyday Pakistani cultural knowledge across five categories—**Recipes**, **Remedies**, **Crafts**, **Farming Methods**, and **Folk Stories**—submitted in **Urdu or English** or pasted from social media with source attribution.

## Core Architecture

1. **Submit & Collector Agent**: Accepts raw Urdu/English stories or pasted social posts with source credit, extracts structured archival fields (`title`, `category`, `region`, `materialsOrSteps`, `learnedFrom`, `source`, `summary`), and asks **one follow-up question** if an essential detail is missing.
2. **Checker Agent**: Audits submissions before saving to Firestore—flagging unsafe or unverified health claims (`caution_flagged` vs `verified_safe`) and checking whether the tradition is practiced in Pakistan (`confirmed_pakistani`, `cross_regional_shared`, or `needs_review`).
3. **Browse, Search & Grounded Q&A**: Browse and filter 8 pre-seeded Pakistani heritage records plus community submissions, and query **Ask the Archive** (answers strictly from saved Firestore entries with citations).

---

## Option A: Run the Python FastAPI + Vertex AI Backend Locally

### Prerequisites
- Python 3.11+
- Google Cloud CLI authenticated with Application Default Credentials (`gcloud auth application-default login`) with access to project `gdp-event-cu4iit` (Vertex AI + Firestore).

### Local Run Steps
```bash
python -m venv .venv
source .venv/bin/activate
pip install -r backend/requirements.txt

export VERTEX_PROJECT_ID="gdp-event-cu4iit"
export VERTEX_LOCATION="us-central1"
export FIRESTORE_DATABASE_ID="ai-studio-5e552750-1bd6-456d-b9d9-83d88d866d9a"

uvicorn backend.main:app --reload --port 8000
```
Open `http://localhost:8000` to use the FastAPI + HTML/JS app (`static/index.html`). On startup, the server seeds the 8 sample Pakistani heritage entries into Firestore if they are not already present.

### Deploy Python FastAPI to Cloud Run
Copy `backend/Dockerfile` to the project root when deploying the standalone Python service, or build directly with it:
```bash
cp backend/Dockerfile Dockerfile
gcloud run deploy virsa-archive \
  --source . \
  --project gdp-event-cu4iit \
  --region us-central1 \
  --allow-unauthenticated
```

---

## Option B: Run the AI Studio Web App (Express + React + Firestore)

```bash
npm install
npm run dev
```
Runs on `http://localhost:3000` with `GEMINI_API_KEY` and `firebase-applet-config.json`.
