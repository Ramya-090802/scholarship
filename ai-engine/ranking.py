"""Deterministic + TF-IDF scholarship ranking logic for Scholarship Navigator AI."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity


UNRESTRICTED_STATES = {"all", "all india"}


def _to_str(value: Any) -> str:
    if value is None:
        return ""
    if isinstance(value, (list, tuple)):
        return " ".join(str(v).strip() for v in value if v is not None)
    return str(value).strip()


def _parse_deadline_days(deadline: Any) -> Optional[float]:
    if not deadline:
        return None
    try:
        if isinstance(deadline, str):
            dt = datetime.fromisoformat(deadline.replace("Z", "+00:00"))
        elif isinstance(deadline, datetime):
            dt = deadline
        else:
            return None
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        delta = (dt - datetime.now(timezone.utc)).total_seconds() / 86400.0
        return delta
    except Exception:
        return None


def _compute_tfidf_scores(student_text: str, sch_texts: List[str]) -> List[float]:
    if not student_text.strip() or not sch_texts:
        return [0.0] * len(sch_texts)

    corpus = [student_text] + sch_texts
    try:
        vectorizer = TfidfVectorizer(stop_words="english", ngram_range=(1, 2))
        matrix = vectorizer.fit_transform(corpus)
        sims = cosine_similarity(matrix[0:1], matrix[1:]).flatten()
        return [float(max(0.0, min(1.0, s))) for s in sims]
    except ValueError:
        return [0.0] * len(sch_texts)


def rank_scholarships(
    student: Dict[str, Any],
    scholarships: List[Dict[str, Any]],
) -> List[Dict[str, Any]]:
    """Rank eligible scholarships using TF-IDF relevance + structured student alignment."""
    if not scholarships:
        return []

    student_level = _to_str(student.get("educationLevel") or student.get("level")).lower()
    student_course = _to_str(student.get("course")).lower()
    student_state = _to_str(student.get("state")).lower()
    student_category = _to_str(student.get("category")).lower()
    student_interests = student.get("interests") or []
    student_text = " ".join(
        part
        for part in [
            student_level,
            student_course,
            student_state,
            student_category,
            _to_str(student_interests),
        ]
        if part
    )

    sch_texts = [
        " ".join(
            part
            for part in [
                _to_str(s.get("title")),
                _to_str(s.get("description")),
                _to_str(s.get("provider")),
                _to_str(s.get("educationLevels")),
                _to_str(s.get("eligibleCourses")),
                _to_str(s.get("eligibleStates")),
                _to_str(s.get("eligibleCategories")),
            ]
            if part
        )
        for s in scholarships
    ]

    tfidf_scores = _compute_tfidf_scores(student_text, sch_texts)
    ranked: List[Dict[str, Any]] = []

    for idx, s in enumerate(scholarships):
        reasons: List[str] = []
        structured_points = 0.0
        structured_max = 0.0

        # 1. Education level signal
        edu_levels = [str(l).strip().lower() for l in (s.get("educationLevels") or []) if l]
        if edu_levels:
            structured_max += 25.0
            if student_level and student_level in edu_levels:
                structured_points += 25.0
                reasons.append("Matches education level")
        else:
            structured_max += 25.0
            structured_points += 18.0
            reasons.append("Open to all education levels")

        # 2. State signal (treating All India / empty as unrestricted)
        states = [str(st).strip().lower() for st in (s.get("eligibleStates") or []) if st]
        if not states or any(st in UNRESTRICTED_STATES for st in states):
            structured_max += 20.0
            structured_points += 16.0
            reasons.append("Open across India")
        else:
            structured_max += 20.0
            if student_state and student_state in states:
                structured_points += 20.0
                reasons.append("Matches domicile state")

        # 3. Course / field signal
        courses = [str(c).strip().lower() for c in (s.get("eligibleCourses") or []) if c]
        if courses:
            structured_max += 25.0
            if student_course and any(c in student_course or student_course in c for c in courses):
                structured_points += 25.0
                reasons.append("Course aligns with scholarship criteria")
        elif student_course:
            structured_max += 25.0
            title_desc = f"{_to_str(s.get('title'))} {_to_str(s.get('description'))}".lower()
            tokens = [t for t in student_course.replace(".", " ").split() if len(t) >= 2]
            if tokens and any(t in title_desc for t in tokens):
                structured_points += 22.0
                reasons.append("Matches student course focus")
            else:
                structured_points += 12.0

        # 4. Deadline urgency signal (tie-breaker & active window)
        days_left = _parse_deadline_days(s.get("deadline"))
        urgency_bonus = 0.0
        if days_left is not None and days_left >= 0:
            if days_left <= 14:
                urgency_bonus = 10.0
                reasons.append("Closing soon")
            elif days_left <= 45:
                urgency_bonus = 6.0

        # Combine TF-IDF semantic score (up to 30 pts) + structured fit (up to 60 pts) + urgency (up to 10 pts)
        tfidf_component = tfidf_scores[idx] * 30.0
        if tfidf_scores[idx] >= 0.15:
            reasons.append("Strong profile keyword relevance")

        struct_component = (
            (structured_points / structured_max) * 60.0 if structured_max > 0 else 45.0
        )
        raw_score = round(min(100.0, max(0.0, struct_component + tfidf_component + urgency_bonus)))

        if raw_score >= 80:
            rank_label = "Strong Match"
        elif raw_score >= 60:
            rank_label = "Good Match"
        else:
            rank_label = "Eligible Match"

        ranked.append(
            {
                "id": str(s.get("id") or s.get("_id") or ""),
                "semanticScore": int(raw_score),
                "rankLabel": rank_label,
                "rankReasons": reasons[:4] if reasons else ["Meets base eligibility criteria"],
                "_sortDeadline": days_left if days_left is not None else 999999.0,
            }
        )

    ranked.sort(key=lambda r: (-r["semanticScore"], r["_sortDeadline"]))
    for r in ranked:
        r.pop("_sortDeadline", None)

    return ranked
