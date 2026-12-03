"""API contract tests for routers/social_media.py endpoints."""

from __future__ import annotations

import io
from pathlib import Path
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app.services.social_media_config import SocialMediaConfigService
from app.services.social_media_renderer import SocialMediaRenderer

pytestmark = pytest.mark.api


def _png_bytes(size=(1080, 1350)) -> bytes:
    im = Image.new("RGB", size, (18, 77, 57))
    buf = io.BytesIO()
    im.save(buf, format="PNG")
    return buf.getvalue()


def test_template_matrix_upload_preview_render_and_delete_flow(
    api_client: TestClient, monkeypatch: pytest.MonkeyPatch, tmp_path: Path
):
    isolated_cfg = SocialMediaConfigService(templates_dir=tmp_path / "templates")
    isolated_renderer = SocialMediaRenderer(config_service=isolated_cfg)
    monkeypatch.setattr("app.routers.social_media.social_media_config_service", isolated_cfg)
    monkeypatch.setattr("app.routers.social_media.social_media_renderer", isolated_renderer)

    status_resp = api_client.get("/api/social-media/templates/status")
    assert status_resp.status_code == 200
    assert status_resp.json()["data"]["total_count"] == 20
    assert status_resp.json()["data"]["ready_count"] == 0

    # Render without template fails explicitly with 400
    no_tpl_resp = api_client.post(
        "/api/social-media/render",
        json={
            "language_variant": "spanish_latam",
            "category": "expression",
            "expression": "Echar una mano",
            "explanation": "Ayudar a alguien en una tarea.",
        },
    )
    assert no_tpl_resp.status_code == 400

    # Placeholder preview succeeds even before template upload
    ph_resp = api_client.post(
        "/api/social-media/preview",
        json={
            "language_variant": "spanish_latam",
            "category": "expression",
            "expression": "Echar una mano",
            "explanation": "Ayudar a alguien en una tarea.",
            "use_placeholder_if_missing": True,
        },
    )
    assert ph_resp.status_code == 200
    assert ph_resp.json()["data"]["used_placeholder"] is True
    assert ph_resp.json()["data"]["image_base64"].startswith("data:image/png;base64,")

    # Upload template via API
    upload_resp = api_client.post(
        "/api/social-media/templates/spanish_latam/expression",
        files={"file": ("tpl.png", _png_bytes(), "image/png")},
    )
    assert upload_resp.status_code == 200
    assert upload_resp.json()["data"]["exists"] is True

    # Final render & save succeeds now
    render_resp = api_client.post(
        "/api/social-media/render",
        json={
            "language_variant": "spanish_latam",
            "category": "expression",
            "expression": "Echar una mano",
            "explanation": "Ayudar a alguien en una tarea.",
            "engagement_question": "¿Cómo la usarías?",
        },
    )
    assert render_resp.status_code == 200
    asset = render_resp.json()["data"]
    asset_id = asset["asset_id"]
    assert asset["relative_path"].startswith("spanish_latam/expression/")

    # Serve & delete image
    img_resp = api_client.get(f"/api/social-media/assets/{asset_id}/image")
    assert img_resp.status_code == 200
    assert img_resp.headers["content-type"] == "image/png"

    list_resp = api_client.get("/api/social-media/assets?language_variant=spanish_latam")
    assert list_resp.status_code == 200
    assert len(list_resp.json()["data"]["assets"]) == 1

    del_resp = api_client.delete(f"/api/social-media/assets/{asset_id}")
    assert del_resp.status_code == 200
    assert api_client.get(f"/api/social-media/assets/{asset_id}/image").status_code == 404


@patch("app.routers.social_media.social_media_content_service.draft_content")
def test_generate_content_endpoint(mock_draft, api_client: TestClient):
    mock_draft.return_value = {
        "language_variant": "italian",
        "category": "game",
        "script_id": "",
        "model_used": "gemini-3.5-flash-lite",
        "heading": "SCEGLI LA RISPOSTA GIUSTA",
        "expression": "",
        "explanation": "",
        "example": "",
        "question": "Domani ___ al mare.",
        "options": ["andrò", "andavo", "sono andato"],
        "correct_answer": "andrò",
        "dialogue": [],
        "prompt_gap": "",
        "fact": "",
        "additional_context": "",
        "engagement_question": "Qual è la tua risposta?",
    }

    resp = api_client.post(
        "/api/social-media/generate-content",
        json={"language_variant": "italian", "category": "game", "topic": "futuro semplice"},
    )
    assert resp.status_code == 200
    assert resp.json()["data"]["correct_answer"] == "andrò"
