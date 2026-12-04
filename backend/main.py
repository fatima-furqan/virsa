import os
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from google.cloud import firestore
from pydantic import BaseModel, Field

from backend.agents import (
    run_ask_archive,
    run_checker_agent,
    run_collector_agent,
)
from backend.seed_data import SEED_ENTRIES

PROJECT_ID = os.getenv("VERTEX_PROJECT_ID", "gdp-event-cu4iit")
FIRESTORE_DB = os.getenv(
    "FIRESTORE_DATABASE_ID",
    "ai-studio-5e552750-1bd6-456d-b9d9-83d88d866d9a",
)
COLLECTION_NAME = "heritage_entries"

app = FastAPI(title="Virsa Heritage Archive API", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

STATIC_DIR = Path(__file__).resolve().parent.parent / "static"


def get_db() -> firestore.Client:
    return firestore.Client(project=PROJECT_ID, database=FIRESTORE_DB)


def ensure_seeded(db: firestore.Client) -> int:
    col = db.collection(COLLECTION_NAME)
    existing = {doc.id for doc in col.select([]).stream()}
    seeded = 0
    now = datetime.now(timezone.utc)
    for item in SEED_ENTRIES:
        if item["id"] in existing:
            continue
        payload = {
            **item,
            "imageUrl": "",
            "authorUid": "seed_archivist",
            "createdAt": now,
            "updatedAt": now,
        }
        payload.pop("id", None)
        col.document(item["id"]).set(payload)
        seeded += 1
    return seeded


@app.on_event("startup")
def startup_seed() -> None:
    try:
        db = get_db()
        ensure_seeded(db)
    except Exception as exc:
        print(f"[Virsa startup] Firestore seed skipped or deferred: {exc}")


class CollectorRequest(BaseModel):
    rawText: str = Field(..., min_length=1, max_length=4000)
    sourceCredit: Optional[str] = Field(default=None, max_length=240)
    followUpAnswer: Optional[str] = Field(default=None, max_length=1000)
    previousDraft: Optional[Dict[str, Any]] = None


class CheckerRequest(BaseModel):
    entry: Dict[str, Any]


class SaveEntryRequest(BaseModel):
    title: str = Field(..., min_length=2, max_length=160)
    category: str
    region: str = Field(..., min_length=2, max_length=100)
    materialsOrSteps: List[str] = Field(..., min_length=1, max_length=20)
    learnedFrom: str = Field(..., min_length=1, max_length=160)
    source: str = Field(..., min_length=1, max_length=240)
    rawText: str = Field(..., min_length=1, max_length=4000)
    language: str = "English"
    summary: str = Field(..., min_length=1, max_length=600)
    safetyStatus: str = "verified_safe"
    safetyNotes: str = ""
    pakistanPracticeStatus: str = "confirmed_pakistani"
    pakistanPracticeNotes: str = ""
    authorName: str = "Community Contributor"


class AskArchiveRequest(BaseModel):
    question: str = Field(..., min_length=1, max_length=500)


@app.get("/api/health")
def health() -> Dict[str, str]:
    return {"status": "ok", "project": PROJECT_ID, "database": FIRESTORE_DB}


@app.get("/api/entries")
def list_entries(q: Optional[str] = None, category: Optional[str] = None) -> Dict[str, Any]:
    db = get_db()
    docs = (
        db.collection(COLLECTION_NAME)
        .where("visibility", "==", "public")
        .stream()
    )
    items: List[Dict[str, Any]] = []
    for doc in docs:
        data = doc.to_dict() or {}
        data["id"] = doc.id
        if category and category != "All" and data.get("category") != category:
            continue
        if q and q.strip():
            needle = q.strip().lower()
            blob = " ".join(
                [
                    str(data.get("title", "")),
                    str(data.get("region", "")),
                    str(data.get("summary", "")),
                    str(data.get("rawText", "")),
                    str(data.get("learnedFrom", "")),
                    " ".join(data.get("materialsOrSteps", [])),
                ]
            ).lower()
            if needle not in blob:
                continue
        items.append(data)
    return {"entries": items}


@app.post("/api/entries/seed")
def seed_entries_endpoint() -> Dict[str, Any]:
    db = get_db()
    count = ensure_seeded(db)
    return {"seeded": count}


@app.post("/api/collector")
def collector_endpoint(body: CollectorRequest) -> Dict[str, Any]:
    try:
        draft = run_collector_agent(
            raw_text=body.rawText,
            source_credit=body.sourceCredit,
            follow_up_answer=body.followUpAnswer,
            previous_draft=body.previousDraft,
        )
        return {"draft": draft}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.post("/api/checker")
def checker_endpoint(body: CheckerRequest) -> Dict[str, Any]:
    try:
        verification = run_checker_agent(body.entry)
        return {"verification": verification}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.post("/api/entries")
def create_entry(body: SaveEntryRequest) -> Dict[str, Any]:
    db = get_db()
    now = datetime.now(timezone.utc)
    doc_ref = db.collection(COLLECTION_NAME).document()
    payload = {
        **body.model_dump(),
        "imageUrl": "",
        "visibility": "public",
        "isSeeded": False,
        "authorUid": "fastapi_contributor",
        "createdAt": now,
        "updatedAt": now,
    }
    doc_ref.set(payload)
    return {"id": doc_ref.id, "status": "saved"}


@app.post("/api/archive/ask")
def ask_archive_endpoint(body: AskArchiveRequest) -> Dict[str, Any]:
    db = get_db()
    docs = (
        db.collection(COLLECTION_NAME)
        .where("visibility", "==", "public")
        .stream()
    )
    entries = []
    for doc in docs:
        data = doc.to_dict() or {}
        data["id"] = doc.id
        entries.append(data)

    if not entries:
        return {
            "answer": "The archive currently has no saved entries.",
            "citedEntryIds": [],
            "citedTitles": [],
        }

    try:
        return run_ask_archive(body.question, entries)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


if STATIC_DIR.exists():
    app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")


@app.get("/")
def serve_frontend() -> FileResponse:
    return FileResponse(str(STATIC_DIR / "index.html"))
