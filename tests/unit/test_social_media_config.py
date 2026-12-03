"""Unit tests for SocialMediaConfigService 20-template matrix and layout config."""

from __future__ import annotations

import io
from pathlib import Path

import pytest
from PIL import Image

from app.services.social_media_config import (
    CANVAS_SIZE,
    CATEGORY_SURFACE_COLORS,
    SocialMediaConfigError,
    SocialMediaConfigService,
)

pytestmark = pytest.mark.unit


def _make_png_bytes(size=(1080, 1350), color=(18, 77, 57)) -> bytes:
    im = Image.new("RGB", size, color)
    buf = io.BytesIO()
    im.save(buf, format="PNG")
    return buf.getvalue()


def test_matrix_status_tracks_20_slots_and_separates_spanish_variants(tmp_path: Path):
    svc = SocialMediaConfigService(templates_dir=tmp_path)
    spain_path = svc.get_template_path("spanish_spain", "expression")
    spain_path.parent.mkdir(parents=True, exist_ok=True)
    spain_path.write_bytes(_make_png_bytes())

    status = svc.get_template_matrix_status()
    assert status["total_count"] == 20
    assert status["ready_count"] == 1

    # spanish_latam must NEVER silently fall back to spanish_spain
    assert svc.template_exists("spanish_spain", "expression") is True
    assert svc.template_exists("spanish_latam", "expression") is False


def test_category_surface_color_cannot_be_overridden_by_language_override(tmp_path: Path):
    cfg_path = tmp_path / "layout_config.json"
    cfg_path.write_text(
        '{"overrides": {"spanish_latam/game": {"surface_color": "#FF0000", "padding": {"x": 0.04}}}}',
        encoding="utf-8",
    )
    svc = SocialMediaConfigService(templates_dir=tmp_path, config_path=cfg_path)
    layout = svc.resolve_layout("spanish_latam", "game")
    assert layout["category"]["surface_color"] == CATEGORY_SURFACE_COLORS["game"]
    assert layout["category"]["padding"]["x"] == 0.04


def test_save_uploaded_template_normalizes_and_rejects_bad_aspect_or_invalid_slot(tmp_path: Path):
    svc = SocialMediaConfigService(templates_dir=tmp_path)
    res = svc.save_uploaded_template("italian", "fun_fact", _make_png_bytes(size=(1122, 1402)))
    assert res["exists"] is True
    assert (res["width"], res["height"]) == CANVAS_SIZE
    assert svc.template_exists("italian", "fun_fact") is True

    with pytest.raises(SocialMediaConfigError, match="aspect ratio"):
        svc.save_uploaded_template("italian", "game", _make_png_bytes(size=(1080, 1080)))

    with pytest.raises(SocialMediaConfigError, match="Unsupported language_variant"):
        svc.normalize_variant("portuguese")

    with pytest.raises(SocialMediaConfigError, match="Unsupported category"):
        svc.normalize_category("vlog")
