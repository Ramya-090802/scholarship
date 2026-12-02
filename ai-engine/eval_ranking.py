"""Offline evaluation & sanity checks for ai-engine/ranking.py."""

from ranking import rank_scholarships


def run_eval() -> None:
    student = {
        "educationLevel": "undergraduate",
        "course": "B.Tech Computer Science",
        "state": "Karnataka",
        "category": "OBC",
        "interests": ["engineering", "software"],
    }

    scholarships = [
        {
            "id": "arts-1",
            "title": "Classical Music & Fine Arts Grant",
            "description": "Support for vocal and performing arts students.",
            "provider": "Arts Council",
            "educationLevels": ["undergraduate"],
            "eligibleStates": ["All India"],
            "deadline": "2027-06-01T00:00:00Z",
        },
        {
            "id": "stem-1",
            "title": "Engineering & Computer Science Merit Fellowship",
            "description": "Tuition fellowship for B.Tech Computer Science and software engineering undergraduates.",
            "provider": "Tech Foundation",
            "educationLevels": ["undergraduate"],
            "eligibleCourses": ["B.Tech Computer Science"],
            "eligibleStates": ["Karnataka"],
            "deadline": "2027-03-01T00:00:00Z",
        },
    ]

    ranked = rank_scholarships(student, scholarships)
    assert len(ranked) == 2, f"Expected 2 results, got {len(ranked)}"
    assert ranked[0]["id"] == "stem-1", f"Expected stem-1 first, got {ranked[0]}"
    assert ranked[0]["semanticScore"] > ranked[1]["semanticScore"]
    assert ranked[0]["rankLabel"] in {"Strong Match", "Good Match", "Eligible Match"}
    assert len(ranked[0]["rankReasons"]) >= 1
    assert rank_scholarships(student, []) == []
    print("eval_ranking.py passed:", ranked)


if __name__ == "__main__":
    run_eval()
