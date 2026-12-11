"""API contract tests for enriched routers/lingoverse.py endpoints."""

from __future__ import annotations

import json
from pathlib import Path
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient

from app.routers import lingoverse as lv_router
from app.services.sheet_service import SheetService
from helpers import make_script_record

pytestmark = pytest.mark.api


def _seed_exercise_file(cid: str, lang: str = "english", vtype: str = "expression") -> None:
    ex_root: Path = lv_router.lingoverse_export_service.exercise_exports_dir
    d = ex_root / lang / vtype
    d.mkdir(parents=True, exist_ok=True)
    (d / f"{cid}_exercise.json").write_text(
        json.dumps(
            {
                "id": cid,
                "language": lang.capitalize(),
                "video_type": vtype.upper(),
                "pedagogy": {"target_expression": "Break a leg"},
                "context": {"scenario": "Theater"},
                "script": {"title": "Local Working Title", "sections": {"hook": "Hi"}, "in_video_quiz": None},
                "exercise_config": {"avoid_repeating_in_video_quiz": True, "recommended_formats": ["nuance_comparison"]},
            }
        ),
        encoding="utf-8",
    )


@patch.object(SheetService, "fetch_script_by_id")
def test_enriched_editorial_save_export_and_download(mock_fetch, api_client: TestClient):
    _seed_exercise_file("EE01")
    mock_fetch.return_value = make_script_record(
        cid="EE01",
        language="english",
        video_type="expression",
        expression="Break a leg",
        short_title="The old theater lucky secret",
        youtube_video_id="vx6LmScBjms",
    )

    ed_resp = api_client.get("/api/lingoverse/editorial/EE01")
    assert ed_resp.status_code == 200
    data = ed_resp.json()["data"]
    assert data["status"] == "READY"
    assert data["editorial_state"]["local_script_title"] == "Local Working Title"
    assert data["package_preview"]["id"] == "EE01"
    assert data["package_preview"]["youtubeVideoId"] == "vx6LmScBjms"
    assert data["package_preview"]["title"] == "The old theater lucky secret"
    assert data["package_preview"]["script"]["title"] == "Local Working Title"

    save_resp = api_client.put(
        "/api/lingoverse/editorial/EE01",
        json={"title": "The old theater lucky secret", "youtube_video_id": "vx6LmScBjms"},
    )
    assert save_resp.status_code == 200
    assert save_resp.json()["data"]["ready_to_export"] is True

    exp_resp = api_client.post("/api/lingoverse/export/EE01")
    assert exp_resp.status_code == 200
    assert exp_resp.json()["data"]["exported"] is True
    assert exp_resp.json()["data"]["package"]["youtubeVideoId"] == "vx6LmScBjms"

    dl_resp = api_client.get("/api/lingoverse/export/EE01/download")
    assert dl_resp.status_code == 200
    assert dl_resp.json()["id"] == "EE01"


@patch.object(SheetService, "fetch_script_by_id")
def test_batch_export_and_download_endpoint(mock_fetch, api_client: TestClient):
    empty = api_client.post("/api/lingoverse/batch-export", json={"script_ids": []})
    assert empty.status_code == 400

    _seed_exercise_file("EE01", "english", "expression")
    _seed_exercise_file("EG56", "english", "game")
    mock_fetch.side_effect = [
        make_script_record(
            cid="EE01",
            language="english",
            video_type="expression",
            short_title="The old theater lucky secret",
            youtube_video_id="vx6LmScBjms",
        ),
        make_script_record(
            cid="EG56",
            language="english",
            video_type="game",
            short_title="Actually test",
            youtube_video_id="",
        ),
    ]

    resp = api_client.post("/api/lingoverse/batch-export", json={"script_ids": ["EE01", "EG56"]})
    assert resp.status_code == 200
    d = resp.json()["data"]
    assert d["exported_count"] == 1
    assert d["draft_count"] == 1
    assert d["exported"][0]["content_id"] == "EE01"
    assert d["drafts"][0]["script_id"] == "EG56"

    batch_dl = api_client.get("/api/lingoverse/batch-export/download")
    assert batch_dl.status_code == 200
    assert isinstance(batch_dl.json(), list)
    assert batch_dl.json()[0]["id"] == "EE01"
