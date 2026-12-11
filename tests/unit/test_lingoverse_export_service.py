"""Unit tests for enriched LingoVerseExportService (`*_exercise.json` + YouTube title & videoId)."""

from __future__ import annotations

import json
from pathlib import Path
from unittest.mock import MagicMock, patch

import pytest

from app.models.schemas import LingoVerseEditorialUpdateRequest
from app.services.lingoverse_export_service import LingoVerseExportService
from helpers import make_script_record

pytestmark = pytest.mark.unit


def _write_sample_exercise(root: Path, lang: str, vtype: str, cid: str, script_title: str = "Local Draft Title") -> Path:
    target_dir = root / lang / vtype
    target_dir.mkdir(parents=True, exist_ok=True)
    payload = {
        "id": cid,
        "language": lang.capitalize(),
        "video_type": vtype.upper(),
        "pedagogy": {
            "target_expression": "Break a leg",
            "expression_type": "idiomatic",
            "learning_objective": "Use break a leg naturally.",
            "related_content": ["Good luck"],
        },
        "context": {
            "scenario": "Backstage theater.",
            "example_sentence": "Break a leg tonight!",
            "emotional_trigger": "Surprise",
        },
        "script": {
            "title": script_title,
            "sections": {"hook": "Stop saying good luck!"},
            "in_video_quiz": None,
        },
        "exercise_config": {
            "avoid_repeating_in_video_quiz": True,
            "recommended_formats": ["nuance_comparison"],
        },
    }
    p = target_dir / f"{cid}_exercise.json"
    p.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    return p


def test_enriches_exercise_json_preserving_script_title_and_fetching_oembed_title(tmp_path: Path):
    ex_root = tmp_path / "exercise_exports"
    _write_sample_exercise(ex_root, "english", "expression", "EE01", script_title="Theatre Idioms You Must Know")
    _write_sample_exercise(ex_root, "italian", "game", "IG48", script_title="Dare del tu o del lei")

    svc = LingoVerseExportService(
        editorial_path=tmp_path / "ed.json",
        exports_dir=tmp_path / "exports",
        exercise_exports_dir=ex_root,
    )

    # Missing youtubeVideoId & missing title -> DRAFT
    ee01_missing = make_script_record(
        cid="EE01",
        language="english",
        video_type="expression",
        expression="Break a leg",
        short_title="",
    )
    draft_res = svc.export_package(ee01_missing)
    assert draft_res["exported"] is False
    missing_fields = {m["field"] for m in draft_res["missing_fields"]}
    assert "youtubeVideoId" in missing_fields
    assert "title" in missing_fields

    # With oEmbed returning the published Short title -> keeps script.title untouched!
    ee01_ready = make_script_record(
        cid="EE01",
        language="english",
        video_type="expression",
        expression="Break a leg",
        short_title="",
        youtube_video_id="vx6LmScBjms",
    )
    fake_resp = MagicMock(status_code=200)
    fake_resp.json.return_value = {"title": "The old theater lucky secret"}
    with patch("app.services.lingoverse_export_service.requests.get", return_value=fake_resp):
        res = svc.export_package(ee01_ready)

    assert res["exported"] is True
    assert res["status"] == "READY"
    pkg = res["package"]
    assert pkg["id"] == "EE01"
    assert pkg["title"] == "The old theater lucky secret"
    assert pkg["youtubeVideoId"] == "vx6LmScBjms"
    assert pkg["script"]["title"] == "Theatre Idioms You Must Know"
    assert pkg["pedagogy"]["target_expression"] == "Break a leg"
    assert (tmp_path / "exports" / "paquetes" / "EE01.json").is_file()
    assert (tmp_path / "exports" / "batch.json").is_file()

    # Leading-hyphen YouTube ID + fallback to Sheet short_title when offline + manual override
    ig48 = make_script_record(
        cid="IG48",
        language="italian",
        video_type="game",
        short_title="Tu o Lei al direttore?",
        youtube_video_id="-5Al-kBoCjk",
    )
    ig48_res = svc.export_package(ig48)
    assert ig48_res["exported"] is True
    assert ig48_res["package"]["youtubeVideoId"] == "-5Al-kBoCjk"
    assert ig48_res["package"]["title"] == "Tu o Lei al direttore?"

    svc.save_editorial_state(
        ig48,
        LingoVerseEditorialUpdateRequest(title="Tu o Lei? Sfida", youtube_video_id="-5Al-kBoCjk"),
    )
    ig48_updated = svc.export_package(ig48)
    assert ig48_updated["package"]["title"] == "Tu o Lei? Sfida"

    batch_data = json.loads((tmp_path / "exports" / "batch.json").read_text(encoding="utf-8"))
    assert len(batch_data) == 2
    assert {item["id"] for item in batch_data} == {"EE01", "IG48"}


def test_missing_base_exercise_json_is_reported(tmp_path: Path):
    svc = LingoVerseExportService(
        editorial_path=tmp_path / "ed.json",
        exports_dir=tmp_path / "exports",
        exercise_exports_dir=tmp_path / "empty_exercises",
    )
    rec = make_script_record(cid="EE99", short_title="Some Short", youtube_video_id="abc12345")
    res = svc.export_package(rec)
    assert res["exported"] is False
    assert any(m["field"] == "exercise_json" for m in res["missing_fields"])
