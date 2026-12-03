"""
social_media_config.py — 20-Template Matrix Resolver & Configurable Region Loader
for the standalone Instagram/Facebook Social Media Image Studio.
"""

from __future__ import annotations

import copy
import io
import json
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

# pyrefly: ignore[missing-import]
from PIL import Image

LANGUAGE_VARIANTS: Tuple[str, ...] = (
    "english",
    "french",
    "spanish_spain",
    "spanish_latam",
    "italian",
)

LANGUAGE_VARIANT_LABELS: Dict[str, str] = {
    "english": "English",
    "french": "French",
    "spanish_spain": "Spanish (Spain)",
    "spanish_latam": "Spanish (LatAm)",
    "italian": "Italian",
}

SOCIAL_CATEGORIES: Tuple[str, ...] = (
    "expression",
    "game",
    "roleplay",
    "fun_fact",
)

CATEGORY_SURFACE_COLORS: Dict[str, str] = {
    "expression": "#124D39",
    "game": "#082D83",
    "roleplay": "#650D2C",
    "fun_fact": "#371059",
}

CANVAS_SIZE: Tuple[int, int] = (1080, 1350)

DEFAULT_TEMPLATES_DIR = (
    Path(__file__).resolve().parent.parent.parent / "assets" / "social_media_templates"
)

DEFAULT_LAYOUT_CONFIG: Dict[str, Any] = {
    "version": "1.0",
    "canvas": [1080, 1350],
    "palette": {
        "heading": "#FFEE8C",
        "primary": "#FAFAF5",
        "supporting": "#E2E8F0",
        "engagement": "#FFEE8C",
        "divider": "#FFEE8C",
        "option_bg": "rgba(255, 255, 255, 0.13)",
        "option_border": "rgba(255, 238, 140, 0.50)",
        "speaker_bg": "rgba(255, 238, 140, 0.20)",
    },
    "typography": {
        "heading": {"max_px": 56, "min_px": 30, "line_spacing": 1.18},
        "primary": {"max_px": 38, "min_px": 22, "line_spacing": 1.24},
        "supporting": {"max_px": 32, "min_px": 20, "line_spacing": 1.24},
        "option": {"max_px": 34, "min_px": 21, "line_spacing": 1.20},
        "engagement": {"max_px": 34, "min_px": 21, "line_spacing": 1.22},
        "block_gap": 20,
    },
    "categories": {
        "expression": {
            "label": "EXPRESSION",
            "surface_color": "#124D39",
            "text_region": {"x": 0.115, "y": 0.168, "width": 0.77, "height": 0.43},
            "padding": {"x": 0.03, "y": 0.024},
            "exclusion_zones": [
                {"name": "language_badge", "x": 0.52, "y": 0.0, "width": 0.48, "height": 0.13},
                {"name": "mascot", "x": 0.56, "y": 0.605, "width": 0.44, "height": 0.395},
            ],
        },
        "game": {
            "label": "GAME",
            "surface_color": "#082D83",
            "text_region": {"x": 0.115, "y": 0.165, "width": 0.77, "height": 0.375},
            "padding": {"x": 0.03, "y": 0.02},
            "exclusion_zones": [
                {"name": "language_badge", "x": 0.52, "y": 0.0, "width": 0.48, "height": 0.13},
                {"name": "mascot", "x": 0.56, "y": 0.585, "width": 0.44, "height": 0.415},
                {"name": "quiz_prop", "x": 0.0, "y": 0.585, "width": 0.35, "height": 0.415},
            ],
        },
        "roleplay": {
            "label": "ROLEPLAY",
            "surface_color": "#650D2C",
            "text_region": {"x": 0.115, "y": 0.17, "width": 0.77, "height": 0.42},
            "padding": {"x": 0.03, "y": 0.022},
            "exclusion_zones": [
                {"name": "language_badge", "x": 0.52, "y": 0.0, "width": 0.48, "height": 0.13},
                {"name": "mascot", "x": 0.53, "y": 0.595, "width": 0.47, "height": 0.405},
            ],
        },
        "fun_fact": {
            "label": "FUN_FACT",
            "surface_color": "#371059",
            "text_region": {"x": 0.115, "y": 0.17, "width": 0.77, "height": 0.42},
            "padding": {"x": 0.03, "y": 0.022},
            "exclusion_zones": [
                {"name": "language_badge", "x": 0.52, "y": 0.0, "width": 0.48, "height": 0.13},
                {"name": "mascot", "x": 0.55, "y": 0.595, "width": 0.45, "height": 0.405},
            ],
        },
    },
    "overrides": {},
}


class SocialMediaConfigError(ValueError):
    """Raised when an invalid language variant, category, or template configuration is supplied."""


def _deep_merge(base: Dict[str, Any], override: Dict[str, Any]) -> Dict[str, Any]:
    merged = copy.deepcopy(base)
    for k, v in (override or {}).items():
        if isinstance(v, dict) and isinstance(merged.get(k), dict):
            merged[k] = _deep_merge(merged[k], v)
        else:
            merged[k] = copy.deepcopy(v)
    return merged


class SocialMediaConfigService:
    """Resolves the 5x4 template matrix and layout_config.json settings strictly without silent fallback."""

    def __init__(
        self,
        templates_dir: Optional[Path] = None,
        config_path: Optional[Path] = None,
    ):
        self.templates_dir: Path = Path(templates_dir) if templates_dir else DEFAULT_TEMPLATES_DIR
        self.config_path: Path = (
            Path(config_path) if config_path else self.templates_dir / "layout_config.json"
        )

    @staticmethod
    def normalize_variant(language_variant: str) -> str:
        clean = str(language_variant or "").strip().lower()
        if clean not in LANGUAGE_VARIANTS:
            raise SocialMediaConfigError(
                f"Unsupported language_variant '{language_variant}'. Expected one of: {', '.join(LANGUAGE_VARIANTS)}."
            )
        return clean

    @staticmethod
    def normalize_category(category: str) -> str:
        clean = str(category or "").strip().lower()
        if clean == "fun_facts":
            clean = "fun_fact"
        if clean not in SOCIAL_CATEGORIES:
            raise SocialMediaConfigError(
                f"Unsupported category '{category}'. Expected one of: {', '.join(SOCIAL_CATEGORIES)}."
            )
        return clean

    def load_layout_config(self) -> Dict[str, Any]:
        if not self.config_path.is_file():
            return copy.deepcopy(DEFAULT_LAYOUT_CONFIG)
        raw = json.loads(self.config_path.read_text(encoding="utf-8"))
        return _deep_merge(DEFAULT_LAYOUT_CONFIG, raw)

    def resolve_layout(self, language_variant: str, category: str) -> Dict[str, Any]:
        variant = self.normalize_variant(language_variant)
        cat = self.normalize_category(category)
        cfg = self.load_layout_config()

        cat_cfg = copy.deepcopy(cfg["categories"][cat])
        # Surface color is always fixed by category (never overridden by language)
        cat_cfg["surface_color"] = CATEGORY_SURFACE_COLORS[cat]

        override_key = f"{variant}/{cat}"
        override = (cfg.get("overrides") or {}).get(override_key) or {}
        if override:
            protected_color = cat_cfg["surface_color"]
            cat_cfg = _deep_merge(cat_cfg, override)
            cat_cfg["surface_color"] = protected_color

        return {
            "canvas": tuple(cfg.get("canvas") or CANVAS_SIZE),
            "palette": copy.deepcopy(cfg["palette"]),
            "typography": copy.deepcopy(cfg["typography"]),
            "category": cat_cfg,
            "language_variant": variant,
            "category_name": cat,
        }

    def get_template_path(self, language_variant: str, category: str) -> Path:
        variant = self.normalize_variant(language_variant)
        cat = self.normalize_category(category)
        return self.templates_dir / variant / f"{cat}.png"

    def template_exists(self, language_variant: str, category: str) -> bool:
        return self.get_template_path(language_variant, category).is_file()

    def get_template_matrix_status(self) -> Dict[str, Any]:
        slots: List[Dict[str, Any]] = []
        ready_count = 0
        for variant in LANGUAGE_VARIANTS:
            for cat in SOCIAL_CATEGORIES:
                path = self.get_template_path(variant, cat)
                exists = path.is_file()
                width = 0
                height = 0
                if exists:
                    ready_count += 1
                    try:
                        with Image.open(path) as im:
                            width, height = im.size
                    except Exception:
                        width, height = 0, 0
                slots.append({
                    "language_variant": variant,
                    "language_label": LANGUAGE_VARIANT_LABELS[variant],
                    "category": cat,
                    "surface_color": CATEGORY_SURFACE_COLORS[cat],
                    "exists": exists,
                    "filename": f"{variant}/{cat}.png",
                    "width": width,
                    "height": height,
                })

        cfg = self.load_layout_config()
        return {
            "ready_count": ready_count,
            "total_count": len(LANGUAGE_VARIANTS) * len(SOCIAL_CATEGORIES),
            "language_variants": list(LANGUAGE_VARIANTS),
            "categories": list(SOCIAL_CATEGORIES),
            "category_surface_colors": dict(CATEGORY_SURFACE_COLORS),
            "canvas": list(cfg.get("canvas") or CANVAS_SIZE),
            "slots": slots,
        }

    def save_uploaded_template(
        self,
        language_variant: str,
        category: str,
        raw_bytes: bytes,
    ) -> Dict[str, Any]:
        variant = self.normalize_variant(language_variant)
        cat = self.normalize_category(category)
        if not raw_bytes:
            raise SocialMediaConfigError("Uploaded template file is empty.")

        try:
            with Image.open(io.BytesIO(raw_bytes)) as im:
                im.load()
                src_w, src_h = im.size
                if src_w < 400 or src_h < 500:
                    raise SocialMediaConfigError(
                        f"Template resolution too small ({src_w}x{src_h}). Expected 4:5 (e.g. 1080x1350)."
                    )
                aspect = src_w / float(src_h)
                if abs(aspect - 0.8) > 0.08:
                    raise SocialMediaConfigError(
                        f"Template aspect ratio must be 4:5 (0.80), got {src_w}x{src_h} ({aspect:.2f})."
                    )
                normalized = im.convert("RGBA").resize(CANVAS_SIZE, Image.Resampling.LANCZOS)
        except SocialMediaConfigError:
            raise
        except Exception as exc:
            raise SocialMediaConfigError(f"Invalid image file: {exc}") from exc

        dest = self.get_template_path(variant, cat)
        dest.parent.mkdir(parents=True, exist_ok=True)
        normalized.save(dest, format="PNG")

        return {
            "language_variant": variant,
            "category": cat,
            "filename": f"{variant}/{cat}.png",
            "width": CANVAS_SIZE[0],
            "height": CANVAS_SIZE[1],
            "exists": True,
        }


social_media_config_service = SocialMediaConfigService()
