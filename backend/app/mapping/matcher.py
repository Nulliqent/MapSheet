from __future__ import annotations

from typing import Any


def match_profiles(
    source_headers: list[str],
    profiles: list[dict[str, Any]],
    min_overlap: float = 0.6,
) -> list[dict[str, Any]]:
    """Score saved Mapping Profiles against extracted Source Table headers.

    Overlap is computed against each profile's expected source headers
    (`len(expected & actual) / len(expected)`) so an extra newly added vendor
    column does not unfairly penalize a 100% expected header match.
    """
    actual_ordered = list(dict.fromkeys(h for h in source_headers if h))
    actual_set = set(actual_ordered)

    results: list[dict[str, Any]] = []
    for profile in profiles:
        expected_ordered = list(dict.fromkeys(h for h in profile.get("source_headers", []) if h))
        if not expected_ordered:
            continue

        expected_set = set(expected_ordered)
        matched = expected_set & actual_set
        score = len(matched) / len(expected_set)

        if score < min_overlap:
            continue

        missing_columns = [h for h in expected_ordered if h not in actual_set]
        new_columns = [h for h in actual_ordered if h not in expected_set]

        results.append(
            {
                "profile": profile,
                "score": round(score, 4),
                "overlap_percent": int(round(score * 100)),
                "missing_columns": missing_columns,
                "new_columns": new_columns,
            }
        )

    results.sort(
        key=lambda item: (
            -item["score"],
            len(item["missing_columns"]),
            len(item["new_columns"]),
            item["profile"].get("name", ""),
        )
    )
    return results
