"""FastAPI microservice for Scholarship Navigator AI recommendations."""

from __future__ import annotations

import os
from typing import Any, Dict, List, Optional
from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel, Field

from ranking import rank_scholarships

app = FastAPI(title="Scholarship Navigator AI Engine", version="2.0.0")


class RecommendRequest(BaseModel):
    student: Dict[str, Any] = Field(default_factory=dict)
    scholarships: List[Dict[str, Any]] = Field(default_factory=list)


def _verify_internal_key(x_internal_key: Optional[str]) -> None:
    expected = os.getenv("AI_SERVICE_KEY", "").strip()
    if expected and x_internal_key != expected:
        raise HTTPException(status_code=401, detail="Invalid internal service key")


@app.get("/health")
def health() -> Dict[str, str]:
    return {"status": "ok"}


@app.post("/recommend")
def recommend(
    payload: RecommendRequest,
    x_internal_key: Optional[str] = Header(default=None, alias="X-Internal-Key"),
) -> Dict[str, Any]:
    _verify_internal_key(x_internal_key)
    recommendations = rank_scholarships(payload.student, payload.scholarships)
    return {"recommendations": recommendations}
