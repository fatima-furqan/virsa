import json
import os
import random
import time
from typing import Any, Dict, List, Optional
from google import genai
from google.genai import types

VERTEX_PROJECT = os.getenv("VERTEX_PROJECT_ID", "gdp-event-cu4iit")
VERTEX_LOCATION = os.getenv("VERTEX_LOCATION", "us-central1")
PRIMARY_MODEL = os.getenv("GEMINI_MODEL", "gemini-flash-latest")
FALLBACK_MODEL = os.getenv("GEMINI_FALLBACK_MODEL", "gemini-3.1-flash-lite")
MAX_RETRIES = 3
BASE_BACKOFF_SEC = 0.75


def get_vertex_client() -> genai.Client:
    """Initialize Google GenAI client backed by Vertex AI."""
    return genai.Client(
        vertexai=True,
        project=VERTEX_PROJECT,
        location=VERTEX_LOCATION,
    )


def _is_429_error(exc: Exception) -> bool:
    msg = str(exc).upper()
    return "429" in msg or "RESOURCE_EXHAUSTED" in msg


def _is_503_error(exc: Exception) -> bool:
    if _is_429_error(exc):
        return False
    msg = str(exc).upper()
    return "503" in msg or "UNAVAILABLE" in msg


def _generate_with_retry_and_fallback(
    client: genai.Client,
    contents: str,
    config: types.GenerateContentConfig,
):
    last_exc: Optional[Exception] = None

    for model in (PRIMARY_MODEL, FALLBACK_MODEL):
        for attempt in range(MAX_RETRIES + 1):
            try:
                return client.models.generate_content(
                    model=model,
                    contents=contents,
                    config=config,
                )
            except Exception as exc:
                last_exc = exc
                if _is_429_error(exc):
                    break
                if not _is_503_error(exc) or attempt >= MAX_RETRIES:
                    break
                delay = BASE_BACKOFF_SEC * (2**attempt) + random.uniform(0, 0.2)
                time.sleep(delay)

    raise last_exc if last_exc else RuntimeError("Gemini generation failed.")


def run_collector_agent(
    raw_text: str,
    source_credit: Optional[str] = None,
    follow_up_answer: Optional[str] = None,
    previous_draft: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    client = get_vertex_client()

    parts = [
        f"Raw submission text:\n{raw_text.strip()}",
        (
            f"Provided source credit:\n{source_credit.strip()}"
            if source_credit and source_credit.strip()
            else "No separate source credit provided."
        ),
    ]
    if follow_up_answer and follow_up_answer.strip():
        parts.append(
            f"Previous structured draft:\n{json.dumps(previous_draft or {}, ensure_ascii=False)}"
        )
        parts.append(f"Contributor answer to follow-up:\n{follow_up_answer.strip()}")
        parts.append(
            "Incorporate the follow-up answer and return followUpQuestion as an empty string."
        )

    system_instruction = (
        "You are the Collector Agent for Virsa, a Pakistani cultural heritage archive. "
        "Turn raw stories in Urdu or English, or pasted social media posts, into a structured JSON object with keys: "
        "title, category (one of Recipe, Remedy, Craft, Farming Method, Folk Story), region, "
        "materialsOrSteps (list of 1-15 strings), learnedFrom, source, language (English, Urdu, or Bilingual), "
        "summary, and followUpQuestion. Ask ONE followUpQuestion only if an important detail "
        "(such as region in Pakistan, key steps/materials, who it was learned from, or source credit) is missing; "
        "otherwise set followUpQuestion to an empty string."
    )

    response = _generate_with_retry_and_fallback(
        client=client,
        contents="\n\n".join(parts),
        config=types.GenerateContentConfig(
            system_instruction=system_instruction,
            response_mime_type="application/json",
        ),
    )
    return json.loads((response.text or "{}").strip())


def run_checker_agent(entry: Dict[str, Any]) -> Dict[str, Any]:
    client = get_vertex_client()

    system_instruction = (
        "You are the Checker Agent for Virsa, a Pakistani cultural heritage archive. "
        "Return JSON with exactly four keys: "
        "safetyStatus ('verified_safe' or 'caution_flagged'), safetyNotes (string), "
        "pakistanPracticeStatus ('confirmed_pakistani', 'cross_regional_shared', or 'needs_review'), "
        "and pakistanPracticeNotes (string). "
        "Flag unsafe or unverified health claims (disease cure claims, toxic substances, infant dosing) as 'caution_flagged' "
        "with a clear disclaimer, and check whether the tradition is also practiced in Pakistan."
    )

    response = _generate_with_retry_and_fallback(
        client=client,
        contents=f"Verify this entry before saving:\n{json.dumps(entry, ensure_ascii=False, indent=2)}",
        config=types.GenerateContentConfig(
            system_instruction=system_instruction,
            response_mime_type="application/json",
        ),
    )
    return json.loads((response.text or "{}").strip())


def run_ask_archive(question: str, entries: List[Dict[str, Any]]) -> Dict[str, Any]:
    client = get_vertex_client()

    compact = [
        {
            "id": e.get("id"),
            "title": e.get("title"),
            "category": e.get("category"),
            "region": e.get("region"),
            "materialsOrSteps": e.get("materialsOrSteps"),
            "learnedFrom": e.get("learnedFrom"),
            "source": e.get("source"),
            "summary": e.get("summary"),
            "safetyStatus": e.get("safetyStatus"),
            "safetyNotes": e.get("safetyNotes"),
        }
        for e in entries[:60]
    ]

    system_instruction = (
        "You are the Virsa Archive Reference Assistant. "
        "Answer ONLY using facts present in the provided Saved Virsa Archive Entries JSON. "
        "Do NOT use outside knowledge. If the answer is not in the saved entries, state plainly that it is not yet "
        "documented in the saved Virsa archive. Return JSON with keys: answer (string), citedEntryIds (list of strings), "
        "citedTitles (list of strings)."
    )

    response = _generate_with_retry_and_fallback(
        client=client,
        contents=f"Question: {question.strip()}\n\nSaved Virsa Archive Entries:\n{json.dumps(compact, ensure_ascii=False)}",
        config=types.GenerateContentConfig(
            system_instruction=system_instruction,
            response_mime_type="application/json",
        ),
    )
    return json.loads((response.text or "{}").strip())
