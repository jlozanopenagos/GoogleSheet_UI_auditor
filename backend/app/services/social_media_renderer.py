"""
social_media_renderer.py — Pure Python + Pillow 4:5 (1080x1350) Renderer & Structured Asset Store
for Instagram & Facebook educational publications.
"""

from __future__ import annotations

import io
import json
import logging
import re
import threading
import uuid
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

# pyrefly: ignore[missing-import]
from PIL import Image, ImageDraw, ImageFont

from ..models.schemas import SocialMediaContentPayload
from .social_media_config import (
    CATEGORY_SURFACE_COLORS,
    SocialMediaConfigService,
    social_media_config_service,
)

logger = logging.getLogger(__name__)

DEFAULT_FONTS_DIR = Path(__file__).resolve().parent.parent.parent / "assets" / "fonts"
DEFAULT_OUTPUTS_DIR = Path(__file__).resolve().parent.parent.parent / "data" / "social_media_outputs"
DEFAULT_ASSETS_METADATA_PATH = (
    Path(__file__).resolve().parent.parent.parent / "data" / "social_media_assets.json"
)

_EMOJI_BASE_CHAR = r"[\U0001F000-\U0001FAFF\u2600-\u27BF\u2300-\u23FF\u2B00-\u2BFF]"
EMOJI_RUN_REGEX = re.compile(
    rf"(?:{_EMOJI_BASE_CHAR}[\uFE0F\U0001F3FB-\U0001F3FF]?"
    rf"(?:\u200D{_EMOJI_BASE_CHAR}[\uFE0F\U0001F3FB-\U0001F3FF]?)*)+"
)


def _split_text_and_emoji_runs(text: str) -> List[Tuple[str, bool]]:
    """Splits text into ordered `(segment, is_emoji)` runs, stripping `\uFE0F` inside emoji runs."""
    if not text:
        return []
    runs: List[Tuple[str, bool]] = []
    pos = 0
    for match in EMOJI_RUN_REGEX.finditer(text):
        start, end = match.span()
        if start > pos:
            runs.append((text[pos:start], False))
        # Strip VS16 (\uFE0F) so Pillow does not draw a blank advance gap after icons like ➡️
        clean_emoji = match.group(0).replace("\uFE0F", "")
        if clean_emoji:
            runs.append((clean_emoji, True))
        pos = end
    if pos < len(text):
        runs.append((text[pos:], False))
    return runs


class SocialMediaRenderError(ValueError):
    """Raised when template, content, or image inputs are invalid for rendering."""


class SocialMediaLayoutOverflowError(SocialMediaRenderError):
    """Raised when content cannot fit legibly inside the safe 4:5 region at minimum font size."""


def _parse_color(color_str: str, default: Tuple[int, int, int, int] = (255, 255, 255, 255)) -> Tuple[int, int, int, int]:
    raw = str(color_str or "").strip()
    if raw.startswith("#"):
        hex_val = raw.lstrip("#")
        if len(hex_val) == 6:
            return (int(hex_val[0:2], 16), int(hex_val[2:4], 16), int(hex_val[4:6], 16), 255)
        if len(hex_val) == 8:
            return (
                int(hex_val[0:2], 16),
                int(hex_val[2:4], 16),
                int(hex_val[4:6], 16),
                int(hex_val[6:8], 16),
            )
    rgba_match = re.match(
        r"rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([0-9.]+)\s*)?\)",
        raw,
        flags=re.IGNORECASE,
    )
    if rgba_match:
        r = max(0, min(255, int(rgba_match.group(1))))
        g = max(0, min(255, int(rgba_match.group(2))))
        b = max(0, min(255, int(rgba_match.group(3))))
        alpha_f = float(rgba_match.group(4)) if rgba_match.group(4) is not None else 1.0
        a = max(0, min(255, int(round(alpha_f * 255))))
        return (r, g, b, a)
    return default


def _boxes_intersect(a: Tuple[int, int, int, int], b: Tuple[int, int, int, int]) -> bool:
    ax1, ay1, ax2, ay2 = a
    bx1, by1, bx2, by2 = b
    return ax1 < bx2 and ax2 > bx1 and ay1 < by2 and ay2 > by1


def _slugify(text: str, max_len: int = 36) -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9]+", "_", (text or "").strip().lower()).strip("_")
    return (cleaned[:max_len] or "post").strip("_")


@dataclass
class _RenderBlock:
    kind: str  # "heading" | "text" | "divider" | "option" | "dialogue" | "engagement"
    role: str  # "heading" | "primary" | "supporting" | "option" | "engagement" | "divider"
    text: str = ""
    prefix: str = ""
    align: str = "center"


@dataclass
class _MeasuredBlock:
    block: _RenderBlock
    lines: List[str]
    font_size: int
    line_height: int
    width: int
    height: int
    prefix_lines: List[str]


class SocialMediaRenderer:
    """Renders structured educational social media posts onto 4:5 (1080x1350) templates using Pillow."""

    def __init__(
        self,
        config_service: Optional[SocialMediaConfigService] = None,
        fonts_dir: Optional[Path] = None,
    ):
        self.config_service = config_service or social_media_config_service
        self.fonts_dir = Path(fonts_dir) if fonts_dir else DEFAULT_FONTS_DIR

    def _resolve_font_path(self, bold: bool = False) -> Optional[Path]:
        if self.fonts_dir.is_dir():
            patterns = ["*Bold*.ttf", "*SemiBold*.ttf", "*.ttf"] if bold else ["*Regular*.ttf", "*.ttf"]
            for pat in patterns:
                matches = sorted(self.fonts_dir.glob(pat))
                if matches:
                    return matches[0]

        candidates = (
            [
                Path("C:/Windows/Fonts/segoeuib.ttf"),
                Path("C:/Windows/Fonts/arialbd.ttf"),
                Path("C:/Windows/Fonts/calibrib.ttf"),
                Path("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"),
                Path("/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf"),
            ]
            if bold
            else [
                Path("C:/Windows/Fonts/segoeui.ttf"),
                Path("C:/Windows/Fonts/arial.ttf"),
                Path("C:/Windows/Fonts/calibri.ttf"),
                Path("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"),
                Path("/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf"),
            ]
        )
        for cand in candidates:
            if cand.is_file():
                return cand
        return None

    def _load_font(self, size: int, bold: bool = False) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
        path = self._resolve_font_path(bold=bold)
        if path is not None:
            try:
                return ImageFont.truetype(str(path), size=max(10, int(size)))
            except Exception as exc:
                logger.warning("Failed loading font '%s': %s", path, exc)
        try:
            return ImageFont.load_default(size=max(10, int(size)))
        except TypeError:
            return ImageFont.load_default()

    def _resolve_emoji_font_path(self) -> Optional[Path]:
        if self.fonts_dir.is_dir():
            for match in sorted(self.fonts_dir.glob("*Emoji*.ttf")):
                return match
        for cand in (
            Path("C:/Windows/Fonts/seguiemj.ttf"),
            Path("/usr/share/fonts/truetype/noto/NotoColorEmoji.ttf"),
            Path("/System/Library/Fonts/Apple Color Emoji.ttc"),
        ):
            if cand.is_file():
                return cand
        return None

    def _load_emoji_font(self, size: int) -> Optional[ImageFont.FreeTypeFont]:
        path = self._resolve_emoji_font_path()
        if path is None:
            return None
        try:
            return ImageFont.truetype(str(path), size=max(10, int(size)))
        except Exception as exc:
            logger.warning("Failed loading emoji font '%s': %s", path, exc)
            return None

    @staticmethod
    def _segment_advance(font: Any, segment: str) -> float:
        if not segment:
            return 0.0
        if hasattr(font, "getlength"):
            return float(font.getlength(segment))
        bbox = font.getbbox(segment)
        return float(max(0, bbox[2] - bbox[0]))

    def _measure_text_width(self, font: Any, text: str, font_size: int = 32) -> int:
        if not text:
            return 0
        runs = _split_text_and_emoji_runs(text)
        if not any(is_emj for _, is_emj in runs):
            return max(0, int(round(self._segment_advance(font, text))))
        emoji_font = self._load_emoji_font(font_size)
        if emoji_font is None:
            return max(0, int(round(self._segment_advance(font, text))))

        total = 0.0
        for seg, is_emj in runs:
            if is_emj:
                total += self._segment_advance(emoji_font, seg) + 2.0
            else:
                total += self._segment_advance(font, seg)
        return max(0, int(round(total)))

    def _draw_mixed_text(
        self,
        draw: ImageDraw.ImageDraw,
        pos: Tuple[int, int],
        text: str,
        font: Any,
        font_size: int,
        fill: Tuple[int, int, int, int],
        shadow: bool = False,
    ) -> None:
        x, y = float(pos[0]), float(pos[1])
        runs = _split_text_and_emoji_runs(text)
        if not any(is_emj for _, is_emj in runs):
            if shadow:
                draw.text((int(round(x)) + 2, int(round(y)) + 2), text, font=font, fill=(0, 0, 0, 125))
            draw.text((int(round(x)), int(round(y))), text, font=font, fill=fill)
            return

        emoji_font = self._load_emoji_font(font_size)
        emoji_y = int(round(y + font_size * 0.08))
        for seg, is_emj in runs:
            if is_emj and emoji_font is not None:
                try:
                    draw.text(
                        (int(round(x)), emoji_y),
                        seg,
                        font=emoji_font,
                        embedded_color=True,
                    )
                except TypeError:
                    draw.text((int(round(x)), emoji_y), seg, font=emoji_font, fill=fill)
                x += self._segment_advance(emoji_font, seg) + 2.0
            else:
                if shadow:
                    draw.text((int(round(x)) + 2, int(round(y)) + 2), seg, font=font, fill=(0, 0, 0, 125))
                draw.text((int(round(x)), int(round(y))), seg, font=font, fill=fill)
                x += self._segment_advance(font, seg)

    def _wrap_text(self, font: Any, text: str, max_width: int, font_size: int = 32) -> List[str]:
        lines: List[str] = []
        paragraphs = [p.strip() for p in re.split(r"\r?\n", text.strip()) if p.strip()]
        if not paragraphs:
            return []

        for para in paragraphs:
            words = para.split()
            current = ""
            for word in words:
                candidate = word if not current else f"{current} {word}"
                if self._measure_text_width(font, candidate, font_size=font_size) <= max_width:
                    current = candidate
                    continue

                if current:
                    lines.append(current)
                    current = ""

                if self._measure_text_width(font, word, font_size=font_size) <= max_width:
                    current = word
                else:
                    # Break very long unhyphenated token cleanly without dropping characters
                    chunk = ""
                    for ch in word:
                        if self._measure_text_width(font, chunk + ch, font_size=font_size) <= max_width:
                            chunk += ch
                        else:
                            if chunk:
                                lines.append(chunk)
                            chunk = ch
                    current = chunk
            if current:
                lines.append(current)
        return lines

    def validate_content(self, payload: SocialMediaContentPayload) -> Tuple[str, str]:
        variant = self.config_service.normalize_variant(payload.language_variant)
        category = self.config_service.normalize_category(payload.category)

        if category == "expression":
            if not (payload.expression or payload.heading).strip():
                raise SocialMediaRenderError("EXPRESSION posts require 'expression' (main expression).")
            if not (payload.explanation or "").strip():
                raise SocialMediaRenderError("EXPRESSION posts require 'explanation' (meaning or usage).")
        elif category == "game":
            if not (payload.heading or "").strip():
                raise SocialMediaRenderError("GAME posts require 'heading' (challenge heading).")
            if not (payload.question or "").strip():
                raise SocialMediaRenderError("GAME posts require 'question' (main quiz question).")
            opts = [str(o).strip() for o in (payload.options or []) if str(o).strip()]
            if len(opts) < 2 or len(opts) > 4:
                raise SocialMediaRenderError("GAME posts require 2 to 4 multiple-choice options.")
        elif category == "roleplay":
            if not (payload.heading or "").strip():
                raise SocialMediaRenderError("ROLEPLAY posts require 'heading' (scenario title).")
            turns = [t for t in (payload.dialogue or []) if t.speaker.strip() and t.line.strip()]
            if len(turns) < 2:
                raise SocialMediaRenderError("ROLEPLAY posts require at least 2 dialogue turns.")
        elif category == "fun_fact":
            if not (payload.heading or "").strip():
                raise SocialMediaRenderError("FUN_FACT posts require 'heading' (curiosity hook).")
            if not (payload.fact or "").strip():
                raise SocialMediaRenderError("FUN_FACT posts require 'fact' (main fact or explanation).")

        return variant, category

    def _build_blocks(self, payload: SocialMediaContentPayload, category: str) -> List[_RenderBlock]:
        blocks: List[_RenderBlock] = []
        engagement = (payload.engagement_question or "").strip()

        if category == "expression":
            expr_title = (payload.expression or payload.heading or "").strip()
            blocks.append(_RenderBlock(kind="heading", role="heading", text=expr_title, align="center"))
            blocks.append(_RenderBlock(kind="divider", role="divider"))
            blocks.append(
                _RenderBlock(kind="text", role="primary", text=payload.explanation.strip(), align="center")
            )
            if (payload.example or "").strip():
                blocks.append(
                    _RenderBlock(
                        kind="text",
                        role="supporting",
                        text=f'"{payload.example.strip()}"',
                        align="center",
                    )
                )
            if engagement:
                blocks.append(_RenderBlock(kind="engagement", role="engagement", text=engagement, align="center"))

        elif category == "game":
            blocks.append(_RenderBlock(kind="heading", role="heading", text=payload.heading.strip(), align="center"))
            blocks.append(_RenderBlock(kind="divider", role="divider"))
            blocks.append(
                _RenderBlock(kind="text", role="primary", text=payload.question.strip(), align="center")
            )
            opts = [str(o).strip() for o in (payload.options or []) if str(o).strip()]
            labels = ["A", "B", "C", "D"]
            for idx, opt_text in enumerate(opts):
                # Strip accidental leading "A. " if user typed it already
                clean_opt = re.sub(rf"^{labels[idx]}[\.\)\:\-]\s*", "", opt_text, flags=re.IGNORECASE).strip()
                blocks.append(
                    _RenderBlock(
                        kind="option",
                        role="option",
                        prefix=labels[idx],
                        text=clean_opt or opt_text,
                        align="left",
                    )
                )
            # CRITICAL RULE: Never render payload.correct_answer on the image by default
            if engagement:
                blocks.append(_RenderBlock(kind="engagement", role="engagement", text=engagement, align="center"))

        elif category == "roleplay":
            blocks.append(_RenderBlock(kind="heading", role="heading", text=payload.heading.strip(), align="center"))
            blocks.append(_RenderBlock(kind="divider", role="divider"))
            for turn in payload.dialogue or []:
                if turn.speaker.strip() and turn.line.strip():
                    blocks.append(
                        _RenderBlock(
                            kind="dialogue",
                            role="primary",
                            prefix=turn.speaker.strip(),
                            text=turn.line.strip(),
                            align="left",
                        )
                    )
            if (payload.prompt_gap or "").strip():
                blocks.append(
                    _RenderBlock(
                        kind="text",
                        role="supporting",
                        text=payload.prompt_gap.strip(),
                        align="center",
                    )
                )
            if engagement:
                blocks.append(_RenderBlock(kind="engagement", role="engagement", text=engagement, align="center"))

        elif category == "fun_fact":
            blocks.append(_RenderBlock(kind="heading", role="heading", text=payload.heading.strip(), align="center"))
            blocks.append(_RenderBlock(kind="divider", role="divider"))
            blocks.append(_RenderBlock(kind="text", role="primary", text=payload.fact.strip(), align="center"))
            if (payload.additional_context or "").strip():
                blocks.append(
                    _RenderBlock(
                        kind="text",
                        role="supporting",
                        text=payload.additional_context.strip(),
                        align="center",
                    )
                )
            if engagement:
                blocks.append(_RenderBlock(kind="engagement", role="engagement", text=engagement, align="center"))

        return blocks

    def _measure_layout_at_scale(
        self,
        blocks: List[_RenderBlock],
        inner_width: int,
        typo_cfg: Dict[str, Any],
        scale: float,
    ) -> Tuple[List[_MeasuredBlock], int, bool]:
        measured: List[_MeasuredBlock] = []
        hit_floor = False
        base_gap = max(10, int(round(int(typo_cfg.get("block_gap", 20)) * max(0.65, scale))))

        total_height = 0
        for idx, blk in enumerate(blocks):
            if blk.kind == "divider":
                mb = _MeasuredBlock(
                    block=blk,
                    lines=[],
                    font_size=0,
                    line_height=0,
                    width=min(240, int(inner_width * 0.35)),
                    height=4,
                    prefix_lines=[],
                )
                measured.append(mb)
                total_height += mb.height + (base_gap // 2 if idx < len(blocks) - 1 else 0)
                continue

            role_cfg = typo_cfg[blk.role]
            max_px = int(role_cfg["max_px"])
            min_px = int(role_cfg["min_px"])
            line_mult = float(role_cfg.get("line_spacing", 1.22))
            font_px = int(round(max_px * scale))
            if font_px <= min_px:
                font_px = min_px
                hit_floor = True

            is_bold = blk.role in ("heading", "engagement", "option")
            font = self._load_font(font_px, bold=is_bold)
            line_h = int(round(font_px * line_mult))

            if blk.kind == "option":
                badge_w = int(round(font_px * 1.45))
                pad_x = 18
                pad_y = 10
                text_w = max(80, inner_width - (pad_x * 2) - badge_w - 14)
                wrapped = self._wrap_text(font, blk.text, text_w, font_size=font_px)
                block_h = max(badge_w + 8, (len(wrapped) * line_h) + (pad_y * 2))
                mb = _MeasuredBlock(
                    block=blk,
                    lines=wrapped,
                    font_size=font_px,
                    line_height=line_h,
                    width=inner_width,
                    height=block_h,
                    prefix_lines=[blk.prefix],
                )
            elif blk.kind == "dialogue":
                speaker_font = self._load_font(font_px, bold=True)
                speaker_label = f"{blk.prefix}:"
                speaker_w = self._measure_text_width(speaker_font, speaker_label, font_size=font_px) + 16
                text_w = max(80, inner_width - speaker_w - 14)
                body_font = self._load_font(font_px, bold=False)
                wrapped = self._wrap_text(body_font, blk.text, text_w, font_size=font_px)
                block_h = max(line_h, len(wrapped) * line_h)
                mb = _MeasuredBlock(
                    block=blk,
                    lines=wrapped,
                    font_size=font_px,
                    line_height=line_h,
                    width=inner_width,
                    height=block_h,
                    prefix_lines=[speaker_label],
                )
            else:
                wrapped = self._wrap_text(font, blk.text, inner_width, font_size=font_px)
                block_h = max(line_h, len(wrapped) * line_h)
                mb = _MeasuredBlock(
                    block=blk,
                    lines=wrapped,
                    font_size=font_px,
                    line_height=line_h,
                    width=inner_width,
                    height=block_h,
                    prefix_lines=[],
                )

            measured.append(mb)
            gap_after = 0
            if idx < len(blocks) - 1:
                if blk.kind == "option" and blocks[idx + 1].kind == "option":
                    gap_after = max(8, base_gap // 2)
                elif blk.kind == "dialogue" and blocks[idx + 1].kind == "dialogue":
                    gap_after = max(10, int(base_gap * 0.6))
                else:
                    gap_after = base_gap
            total_height += mb.height + gap_after

        return measured, total_height, hit_floor

    def _fit_blocks(
        self,
        blocks: List[_RenderBlock],
        inner_width: int,
        inner_height: int,
        typo_cfg: Dict[str, Any],
    ) -> Tuple[List[_MeasuredBlock], int, int]:
        scale = 1.0
        min_scale = 0.45
        while scale >= min_scale:
            measured, total_h, hit_floor = self._measure_layout_at_scale(
                blocks, inner_width, typo_cfg, scale
            )
            if total_h <= inner_height:
                gap = max(10, int(round(int(typo_cfg.get("block_gap", 20)) * max(0.65, scale))))
                return measured, total_h, gap
            if hit_floor and scale <= 0.58:
                break
            scale = round(scale - 0.04, 2)

        raise SocialMediaLayoutOverflowError(
            "Content is too long to fit cleanly at mobile-readable font sizes without overflowing the panel. "
            "Please shorten one or more text blocks."
        )

    @staticmethod
    def _build_placeholder_canvas(
        canvas_size: Tuple[int, int],
        surface_color: str,
        category_label: str,
        variant: str,
    ) -> Image.Image:
        w, h = canvas_size
        base_rgba = _parse_color(surface_color)
        img = Image.new("RGBA", (w, h), base_rgba)
        draw = ImageDraw.Draw(img)

        # Clean chalkboard/panel placeholder border strictly preserving category color (no logos/YouTube UI)
        margin_x = int(round(w * 0.085))
        top_y = int(round(h * 0.145))
        bot_y = int(round(h * 0.625))
        draw.rounded_rectangle(
            [margin_x, top_y, w - margin_x, bot_y],
            radius=28,
            outline=(255, 220, 120, 210),
            width=6,
        )
        # Small top-right calibration badge area & bottom-right mascot placeholder box
        draw.rounded_rectangle(
            [int(w * 0.56), 24, w - 24, int(h * 0.11)],
            radius=22,
            fill=(15, 23, 42, 160),
            outline=(255, 255, 255, 90),
            width=2,
        )
        draw.rounded_rectangle(
            [int(w * 0.58), int(h * 0.63), w - 30, h - 30],
            radius=28,
            fill=(15, 23, 42, 120),
            outline=(255, 255, 255, 70),
            width=2,
        )
        try:
            note_font = ImageFont.load_default(size=16)
        except TypeError:
            note_font = ImageFont.load_default()
        draw.text(
            (32, h - 42),
            f"CALIBRATION PLACEHOLDER · {variant.upper()} · {category_label} ({surface_color})",
            fill=(255, 255, 255, 165),
            font=note_font,
        )
        return img

    def render_image(
        self,
        payload: SocialMediaContentPayload,
        allow_placeholder: bool = False,
    ) -> Tuple[bytes, Dict[str, Any]]:
        variant, category = self.validate_content(payload)
        layout = self.config_service.resolve_layout(variant, category)
        canvas_w, canvas_h = layout["canvas"]
        cat_cfg = layout["category"]
        palette = layout["palette"]
        typo_cfg = layout["typography"]
        surface_color = CATEGORY_SURFACE_COLORS[category]

        template_path = self.config_service.get_template_path(variant, category)
        used_placeholder = False
        if template_path.is_file():
            with Image.open(template_path) as src_im:
                canvas = src_im.convert("RGBA").resize((canvas_w, canvas_h), Image.Resampling.LANCZOS)
        elif allow_placeholder:
            used_placeholder = True
            canvas = self._build_placeholder_canvas(
                (canvas_w, canvas_h),
                surface_color=surface_color,
                category_label=cat_cfg.get("label", category.upper()),
                variant=variant,
            )
        else:
            raise SocialMediaRenderError(
                f"Master template missing for '{variant}/{category}'. Expected file at '{template_path}'. "
                "Upload the master template PNG before rendering."
            )

        region_norm = cat_cfg["text_region"]
        pad_norm = cat_cfg["padding"]
        rx = int(round(region_norm["x"] * canvas_w))
        ry = int(round(region_norm["y"] * canvas_h))
        rw = int(round(region_norm["width"] * canvas_w))
        rh = int(round(region_norm["height"] * canvas_h))

        pad_x = int(round(pad_norm["x"] * canvas_w))
        pad_y = int(round(pad_norm["y"] * canvas_h))

        inner_x = rx + pad_x
        inner_y = ry + pad_y
        inner_w = max(120, rw - (pad_x * 2))
        inner_h = max(120, rh - (pad_y * 2))
        inner_box = (inner_x, inner_y, inner_x + inner_w, inner_y + inner_h)

        exclusion_boxes: List[Tuple[str, Tuple[int, int, int, int]]] = []
        for ez in cat_cfg.get("exclusion_zones") or []:
            ez_box = (
                int(round(ez["x"] * canvas_w)),
                int(round(ez["y"] * canvas_h)),
                int(round((ez["x"] + ez["width"]) * canvas_w)),
                int(round((ez["y"] + ez["height"]) * canvas_h)),
            )
            exclusion_boxes.append((str(ez.get("name") or "exclusion"), ez_box))
            if _boxes_intersect(inner_box, ez_box):
                logger.debug(
                    "Note: inner text box %s overlaps configured zone '%s' %s",
                    inner_box,
                    ez.get("name"),
                    ez_box,
                )

        blocks = self._build_blocks(payload, category)
        measured_blocks, total_h, base_gap = self._fit_blocks(blocks, inner_w, inner_h, typo_cfg)

        overlay = Image.new("RGBA", (canvas_w, canvas_h), (0, 0, 0, 0))
        draw = ImageDraw.Draw(overlay)

        cur_y = inner_y + max(0, (inner_h - total_h) // 2)
        rendered_boxes: List[Tuple[int, int, int, int]] = []

        heading_color = _parse_color(palette["heading"])
        primary_color = _parse_color(palette["primary"])
        supporting_color = _parse_color(palette["supporting"])
        engagement_color = _parse_color(palette["engagement"])
        divider_color = _parse_color(palette["divider"], default=(255, 238, 140, 180))
        option_bg = _parse_color(palette["option_bg"])
        option_border = _parse_color(palette["option_border"])
        speaker_bg = _parse_color(palette["speaker_bg"])

        for idx, mb in enumerate(measured_blocks):
            blk = mb.block
            if blk.kind == "divider":
                div_x1 = inner_x + (inner_w - mb.width) // 2
                draw.rounded_rectangle(
                    [div_x1, cur_y, div_x1 + mb.width, cur_y + mb.height],
                    radius=2,
                    fill=(divider_color[0], divider_color[1], divider_color[2], 150),
                )
                rendered_boxes.append((div_x1, cur_y, div_x1 + mb.width, cur_y + mb.height))
                cur_y += mb.height + (base_gap // 2 if idx < len(measured_blocks) - 1 else 0)
                continue

            if blk.kind == "option":
                card_box = (inner_x, cur_y, inner_x + inner_w, cur_y + mb.height)
                draw.rounded_rectangle(
                    card_box,
                    radius=16,
                    fill=option_bg,
                    outline=option_border,
                    width=2,
                )
                font = self._load_font(mb.font_size, bold=True)
                badge_sz = int(round(mb.font_size * 1.35))
                badge_x = inner_x + 16
                badge_y = cur_y + (mb.height - badge_sz) // 2
                draw.rounded_rectangle(
                    [badge_x, badge_y, badge_x + badge_sz, badge_y + badge_sz],
                    radius=10,
                    fill=heading_color,
                )
                label_text = mb.prefix_lines[0]
                lbl_w = self._measure_text_width(font, label_text, font_size=mb.font_size)
                lbl_x = badge_x + (badge_sz - lbl_w) // 2
                lbl_y = badge_y + max(0, (badge_sz - mb.font_size) // 2 - 2)
                draw.text((lbl_x, lbl_y), label_text, font=font, fill=(15, 23, 42, 255))

                text_x = badge_x + badge_sz + 14
                text_start_y = cur_y + max(6, (mb.height - (len(mb.lines) * mb.line_height)) // 2)
                opt_font = self._load_font(mb.font_size, bold=False)
                for li, line in enumerate(mb.lines):
                    self._draw_mixed_text(
                        draw,
                        (text_x, text_start_y + li * mb.line_height),
                        line,
                        font=opt_font,
                        font_size=mb.font_size,
                        fill=primary_color,
                    )
                rendered_boxes.append(card_box)

            elif blk.kind == "dialogue":
                speaker_font = self._load_font(mb.font_size, bold=True)
                body_font = self._load_font(mb.font_size, bold=False)
                speaker_label = mb.prefix_lines[0]
                sp_w = self._measure_text_width(speaker_font, speaker_label, font_size=mb.font_size) + 16
                pill_h = mb.line_height
                draw.rounded_rectangle(
                    [inner_x, cur_y, inner_x + sp_w, cur_y + pill_h - 2],
                    radius=8,
                    fill=speaker_bg,
                )
                self._draw_mixed_text(
                    draw,
                    (inner_x + 8, cur_y),
                    speaker_label,
                    font=speaker_font,
                    font_size=mb.font_size,
                    fill=heading_color,
                )
                text_x = inner_x + sp_w + 10
                for li, line in enumerate(mb.lines):
                    self._draw_mixed_text(
                        draw,
                        (text_x, cur_y + li * mb.line_height),
                        line,
                        font=body_font,
                        font_size=mb.font_size,
                        fill=primary_color,
                    )
                rendered_boxes.append((inner_x, cur_y, inner_x + inner_w, cur_y + mb.height))

            else:
                is_bold = blk.role in ("heading", "engagement")
                font = self._load_font(mb.font_size, bold=is_bold)
                color = (
                    heading_color
                    if blk.role == "heading"
                    else engagement_color
                    if blk.role == "engagement"
                    else supporting_color
                    if blk.role == "supporting"
                    else primary_color
                )
                for li, line in enumerate(mb.lines):
                    lw = self._measure_text_width(font, line, font_size=mb.font_size)
                    tx = inner_x + (inner_w - lw) // 2 if blk.align == "center" else inner_x
                    ty = cur_y + li * mb.line_height
                    # Crisp subtle drop-shadow for mobile legibility over painted surfaces
                    self._draw_mixed_text(
                        draw,
                        (tx, ty),
                        line,
                        font=font,
                        font_size=mb.font_size,
                        fill=color,
                        shadow=True,
                    )
                rendered_boxes.append((inner_x, cur_y, inner_x + inner_w, cur_y + mb.height))

            gap_after = 0
            if idx < len(measured_blocks) - 1:
                if blk.kind == "option" and measured_blocks[idx + 1].block.kind == "option":
                    gap_after = max(8, base_gap // 2)
                elif blk.kind == "dialogue" and measured_blocks[idx + 1].block.kind == "dialogue":
                    gap_after = max(10, int(base_gap * 0.6))
                else:
                    gap_after = base_gap
            cur_y += mb.height + gap_after

        # Boundary & exclusion-zone safety validation
        for rbox in rendered_boxes:
            if rbox[1] < inner_y - 2 or rbox[3] > inner_y + inner_h + 2:
                raise SocialMediaLayoutOverflowError(
                    "Rendered text extended outside the configured safe text box."
                )
            for ez_name, ez_box in exclusion_boxes:
                if _boxes_intersect(rbox, ez_box):
                    raise SocialMediaLayoutOverflowError(
                        f"Rendered text intersected reserved '{ez_name}' exclusion zone."
                    )

        if payload.show_guides:
            draw.rectangle(
                [rx, ry, rx + rw, ry + rh],
                outline=(56, 189, 248, 220),
                width=3,
            )
            draw.rectangle(
                list(inner_box),
                outline=(52, 211, 153, 220),
                width=2,
            )
            for _, ez_box in exclusion_boxes:
                draw.rectangle(
                    list(ez_box),
                    fill=(244, 63, 94, 45),
                    outline=(244, 63, 94, 210),
                    width=2,
                )

        composited = Image.alpha_composite(canvas, overlay).convert("RGB")
        buf = io.BytesIO()
        composited.save(buf, format="PNG", optimize=True)

        report = {
            "width": canvas_w,
            "height": canvas_h,
            "language_variant": variant,
            "category": category,
            "surface_color": surface_color,
            "used_placeholder": used_placeholder,
            "template_exists": template_path.is_file(),
            "text_region_px": [rx, ry, rx + rw, ry + rh],
            "content_height_px": total_h,
            "max_height_px": inner_h,
            "utilization_pct": round((total_h / float(inner_h)) * 100, 1) if inner_h else 0.0,
            "font_sizes_px": [
                {"role": mb.block.role, "size_px": mb.font_size}
                for mb in measured_blocks
                if mb.font_size > 0
            ],
        }
        return buf.getvalue(), report


class SocialMediaAssetStore:
    """Persists rendered 4:5 PNGs in a `<language_variant>/<category>/` tree and tracks metadata locally."""

    def __init__(
        self,
        outputs_dir: Optional[Path] = None,
        metadata_path: Optional[Path] = None,
    ):
        self.outputs_dir = Path(outputs_dir) if outputs_dir else DEFAULT_OUTPUTS_DIR
        self.metadata_path = Path(metadata_path) if metadata_path else DEFAULT_ASSETS_METADATA_PATH
        self._lock = threading.RLock()
        self._assets: Dict[str, Dict[str, Any]] = {}
        self._load()

    def _load(self) -> None:
        with self._lock:
            if not self.metadata_path.is_file():
                self._assets = {}
                return
            try:
                raw = json.loads(self.metadata_path.read_text(encoding="utf-8"))
                items = raw.get("assets", {}) if isinstance(raw, dict) else {}
                self._assets = items if isinstance(items, dict) else {}
            except Exception:
                self._assets = {}

    def _save(self) -> None:
        with self._lock:
            self.metadata_path.parent.mkdir(parents=True, exist_ok=True)
            payload = {
                "version": "1.0",
                "assets": self._assets,
            }
            self.metadata_path.write_text(
                json.dumps(payload, indent=2, ensure_ascii=False) + "\n",
                encoding="utf-8",
            )

    def save_rendered_asset(
        self,
        png_bytes: bytes,
        payload: SocialMediaContentPayload,
        layout_report: Dict[str, Any],
    ) -> Dict[str, Any]:
        variant = layout_report["language_variant"]
        category = layout_report["category"]
        asset_id = str(uuid.uuid4())
        stamp = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
        title_hint = (
            payload.expression
            or payload.heading
            or payload.question
            or payload.fact
            or category
        )
        slug = _slugify(title_hint)
        filename = f"{stamp}_{slug}_{asset_id[:6]}.png"

        dest_dir = self.outputs_dir / variant / category
        dest_dir.mkdir(parents=True, exist_ok=True)
        dest_path = dest_dir / filename
        dest_path.write_bytes(png_bytes)

        rel_path = f"{variant}/{category}/{filename}"
        record = {
            "asset_id": asset_id,
            "language_variant": variant,
            "category": category,
            "surface_color": layout_report["surface_color"],
            "filename": filename,
            "relative_path": rel_path,
            "image_url": f"/api/social-media/assets/{asset_id}/image",
            "download_url": f"/api/social-media/assets/{asset_id}/image?download=1",
            "script_id": (payload.script_id or "").strip().upper(),
            "correct_answer": (payload.correct_answer or "").strip(),
            "content": payload.model_dump(exclude={"show_guides", "use_placeholder_if_missing"}),
            "layout_report": layout_report,
            "created_at": datetime.now(timezone.utc).isoformat(),
            "status": "generated",
        }
        with self._lock:
            self._assets[asset_id] = record
            self._save()
        return dict(record)

    def list_assets(
        self,
        language_variant: Optional[str] = None,
        category: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        with self._lock:
            items = [dict(v) for v in self._assets.values()]
        if language_variant:
            v_norm = language_variant.strip().lower()
            items = [it for it in items if it.get("language_variant") == v_norm]
        if category:
            c_norm = category.strip().lower()
            items = [it for it in items if it.get("category") == c_norm]
        items.sort(key=lambda x: x.get("created_at", ""), reverse=True)
        return items

    def get_asset(self, asset_id: str) -> Optional[Dict[str, Any]]:
        with self._lock:
            rec = self._assets.get(asset_id)
            return dict(rec) if rec else None

    def get_asset_file_path(self, asset_id: str) -> Optional[Path]:
        rec = self.get_asset(asset_id)
        if not rec:
            return None
        path = (self.outputs_dir / rec["relative_path"]).resolve()
        if path.is_relative_to(self.outputs_dir.resolve()) and path.is_file():
            return path
        return None

    def delete_asset(self, asset_id: str) -> bool:
        with self._lock:
            rec = self._assets.pop(asset_id, None)
            if not rec:
                return False
            path = (self.outputs_dir / rec["relative_path"]).resolve()
            if path.is_relative_to(self.outputs_dir.resolve()) and path.is_file():
                path.unlink(missing_ok=True)
            self._save()
            return True


social_media_renderer = SocialMediaRenderer()
social_media_asset_store = SocialMediaAssetStore()
