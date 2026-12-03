"""Unit tests for root run.py startup dependency checker."""

from __future__ import annotations

import importlib.util
from pathlib import Path
from unittest.mock import patch

import pytest

ROOT_DIR = Path(__file__).resolve().parent.parent.parent


def _load_run_module():
    spec = importlib.util.spec_from_file_location("launcher_run", ROOT_DIR / "run.py")
    assert spec and spec.loader
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


pytestmark = pytest.mark.unit


def test_find_missing_dependencies_all_present_and_missing_variants():
    run_mod = _load_run_module()

    assert run_mod.find_missing_dependencies(spec_finder=lambda _name: object()) == []

    # Accepts either python_multipart or multipart for python-multipart
    missing = run_mod.find_missing_dependencies(
        spec_finder=lambda name: None if name in ("PIL", "python_multipart", "multipart") else object()
    )
    assert missing == ["Pillow", "python-multipart"]

    multipart_fallback = run_mod.find_missing_dependencies(
        spec_finder=lambda name: None if name == "python_multipart" else object()
    )
    assert multipart_fallback == []


def test_ensure_dependencies_reports_missing_without_auto_install(tmp_path: Path, capsys):
    run_mod = _load_run_module()
    req = tmp_path / "requirements.txt"
    req.write_text("Pillow>=10.4.0\n", encoding="utf-8")

    with patch.object(run_mod, "find_missing_dependencies", return_value=["Pillow", "python-multipart"]):
        ok = run_mod.ensure_dependencies(req, auto_install=False)

    assert ok is False
    out = capsys.readouterr().out
    assert "MISSING DEPENDENCIES" in out
    assert "Pillow, python-multipart" in out
    assert "--install-deps" in out
