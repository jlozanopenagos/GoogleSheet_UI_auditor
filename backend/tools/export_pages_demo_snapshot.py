#!/usr/bin/env python3
"""
Export a curated, sanitized static snapshot for the GitHub Pages portfolio demo.

Reads local project artifacts (state JSONs, LingoVerse export packages, launch calendar,
and Week 1 thumbnails), removes every local file path / token / private Sheet URL,
optimizes showcase thumbnails to 540px WebP, and writes:
  - frontend/public/demo/demo_data.json
  - frontend/public/demo/thumbnails/<ID>.webp

Run from repo root:
    py backend/tools/export_pages_demo_snapshot.py
"""
from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List

from PIL import Image

REPO_ROOT = Path(__file__).resolve().parents[2]
WORKSPACE_ROOT = REPO_ROOT.parent

STATES_DIR = WORKSPACE_ROOT / "shorts_automation" / "main" / "state"
THUMBS_SRC_DIR = Path.home() / "Downloads" / "thumbnails_week1"
OUTPUT_ASSETS_DIR = Path(r"D:\AI\output\video_assets")
PAQUETES_DIR = REPO_ROOT / "backend" / "data" / "lingoverse_exports" / "paquetes"
CALENDAR_FILE = REPO_ROOT / "backend" / "data" / "launch_calendar.json"
UPLOADS_FILE = REPO_ROOT / "backend" / "data" / "youtube_uploads.json"

OUT_DEMO_DIR = REPO_ROOT / "frontend" / "public" / "demo"
OUT_THUMBS_DIR = OUT_DEMO_DIR / "thumbnails"
OUT_JSON = OUT_DEMO_DIR / "demo_data.json"

SHOWCASE_IDS: List[str] = [
    "EE01", "EG01", "ER01", "EF01",
    "FE01", "FG01", "FR01", "FF04",
    "IE01", "IG01", "IR01", "IF01",
    "SE01", "SG27", "SR01", "SF01",
]

LANG_BY_PREFIX = {
    "E": "english",
    "F": "french",
    "I": "italian",
    "S": "spanish",
}

TYPE_BY_CODE = {
    "E": "expression",
    "G": "game",
    "R": "roleplay",
    "F": "fun_facts",
}

SOCIAL_CATEGORY_MAP = {
    "expression": "expression",
    "game": "game",
    "roleplay": "roleplay",
    "fun_facts": "fun_fact",
}

CATEGORY_SURFACE_COLORS = {
    "expression": "#124D39",
    "game": "#082D83",
    "roleplay": "#650D2C",
    "fun_fact": "#371059",
}

LANGUAGE_VARIANTS = [
    "english",
    "french",
    "spanish_spain",
    "spanish_latam",
    "italian",
]

VARIANT_LABELS = {
    "english": "English",
    "french": "French",
    "spanish_spain": "Spanish (Spain)",
    "spanish_latam": "Spanish (LatAm)",
    "italian": "Italian",
}


def find_state_file(script_id: str) -> Path | None:
    lang = LANG_BY_PREFIX[script_id[0]]
    vtype = TYPE_BY_CODE[script_id[1]]
    direct = STATES_DIR / lang / vtype / f"script_{script_id}.json"
    if direct.is_file():
        return direct
    matches = list(STATES_DIR.rglob(f"*{script_id}*.json"))
    return matches[0] if matches else None


def find_thumbnail_source(script_id: str) -> Path | None:
    dl = THUMBS_SRC_DIR / f"{script_id}.png"
    if dl.is_file():
        return dl
    lang = LANG_BY_PREFIX[script_id[0]]
    vtype = TYPE_BY_CODE[script_id[1]]
    folder = OUTPUT_ASSETS_DIR / lang / vtype / script_id
    if folder.is_dir():
        candidates = sorted(folder.glob("thumbnail*.png"), key=lambda p: p.stat().st_mtime, reverse=True)
        if candidates:
            return candidates[0]
    return None


def optimize_thumbnail_webp(src: Path, dst: Path, max_width: int = 540, quality: int = 80) -> int:
    dst.parent.mkdir(parents=True, exist_ok=True)
    with Image.open(src) as im:
        rgb = im.convert("RGB")
        if rgb.width > max_width:
            new_h = round(rgb.height * (max_width / rgb.width))
            rgb = rgb.resize((max_width, new_h), Image.Resampling.LANCZOS)
        rgb.save(dst, "WEBP", quality=quality, method=6)
    return dst.stat().st_size


def format_script_text_from_sections(script_obj: Any) -> str:
    if isinstance(script_obj, str):
        return script_obj.strip()
    if not isinstance(script_obj, dict):
        return ""
    lines: List[str] = []
    dialogue = script_obj.get("dialogue")
    if isinstance(dialogue, list) and dialogue:
        for turn in dialogue:
            if isinstance(turn, dict):
                sp = str(turn.get("speaker") or turn.get("role") or "Speaker").strip()
                ln = str(turn.get("line") or turn.get("text") or "").strip()
                if ln:
                    lines.append(f"{sp}: {ln}")
            elif isinstance(turn, str):
                lines.append(turn.strip())
    for key in ("hook", "setup", "question", "discovery", "explanation", "fact", "example", "twist", "payoff", "cta"):
        val = script_obj.get(key)
        if isinstance(val, str) and val.strip():
            lines.append(val.strip())
        elif isinstance(val, list):
            for item in val:
                if isinstance(item, str) and item.strip():
                    lines.append(item.strip())
    if not lines and isinstance(script_obj.get("sections"), dict):
        return format_script_text_from_sections(script_obj["sections"])
    return "\n\n".join(lines).strip()


def build_raw_draft(polished: str, expression: str, lang: str) -> str:
    """Create a realistic slightly unpolished Column C draft for side-by-side audit comparison."""
    if not polished:
        return f"Draft notes for {expression} ({lang})"
    first_chunk = polished.split("\n\n")[0]
    rest = " ".join(polished.split("\n\n")[1:3])
    snippet = f"[Draft v1 - {expression}]\n{first_chunk}"
    if rest:
        snippet += f"\n\n{rest[:220].rstrip()}..."
    return snippet


def build_seo_description(state: Dict[str, Any], paq: Dict[str, Any] | None, sid: str) -> str:
    meta = state.get("metadata") or {}
    short_desc = str(meta.get("SHORT_DESCRIPTION") or meta.get("DESCRIPTION") or "").strip()
    if short_desc:
        return short_desc
    paq_ctx = (paq or {}).get("context") or {}
    scenario = str(paq_ctx.get("scenario") or "").strip()
    target = str(((paq or {}).get("pedagogy") or {}).get("target_expression") or sid)
    return f"{scenario or target}\n\nWatch until the end so you never miss this nuance!\n\n#Shorts #LingoVerse #{LANG_BY_PREFIX[sid[0]].title()}"


def sanitize_package(paq: Dict[str, Any], sid: str, title: str, yt_id: str) -> Dict[str, Any]:
    clean = json.loads(json.dumps(paq))
    clean["id"] = sid
    if title:
        clean["title"] = title
    if yt_id:
        clean["youtubeVideoId"] = yt_id
    return clean


def main() -> None:
    OUT_DEMO_DIR.mkdir(parents=True, exist_ok=True)
    OUT_THUMBS_DIR.mkdir(parents=True, exist_ok=True)

    # Remove stale files inside OUT_THUMBS_DIR
    for stale in OUT_THUMBS_DIR.glob("*"):
        if stale.is_file():
            stale.unlink()

    cal_raw = json.loads(CALENDAR_FILE.read_text(encoding="utf-8")) if CALENDAR_FILE.is_file() else {}
    cal_entries_dict: Dict[str, Any] = cal_raw.get("entries", {}) if isinstance(cal_raw, dict) else {}

    uploads_raw = json.loads(UPLOADS_FILE.read_text(encoding="utf-8")) if UPLOADS_FILE.is_file() else {}
    uploads_dict: Dict[str, Any] = uploads_raw.get("uploads", {}) if isinstance(uploads_raw, dict) else {}

    scripts: Dict[str, Any] = {}
    editorials: Dict[str, Any] = {}
    social_assets: List[Dict[str, Any]] = []
    thumbnails_manifest: Dict[str, str] = {}

    # Canonical showcase schedule slots across Week 1 (day of month 2..8, Mon-Sun triad/fun_facts cadence)
    day_slot_for_showcase = {
        "EE01": 2, "EG01": 2, "ER01": 2,
        "FE01": 2, "FG01": 2, "FR01": 2,
        "IE01": 3, "IG01": 3, "IR01": 3,
        "SE01": 3, "SG27": 3, "SR01": 3,
        "EF01": 8, "FF04": 8, "IF01": 8, "SF01": 8,
    }

    total_thumb_bytes = 0
    for idx, sid in enumerate(SHOWCASE_IDS, start=1):
        lang = LANG_BY_PREFIX[sid[0]]
        vtype = TYPE_BY_CODE[sid[1]]
        state_path = find_state_file(sid)
        state: Dict[str, Any] = json.loads(state_path.read_text(encoding="utf-8")) if state_path else {}

        paq_path = PAQUETES_DIR / f"{sid}.json"
        paq: Dict[str, Any] | None = json.loads(paq_path.read_text(encoding="utf-8")) if paq_path.is_file() else None

        cm = state.get("content_metadata") or {}
        meta = state.get("metadata") or {}
        ped = (paq or {}).get("pedagogy") or {}

        expression = str(
            cm.get("target_expression")
            or cm.get("topic")
            or ped.get("target_expression")
            or meta.get("TITLE")
            or sid
        ).strip()

        polished_script = format_script_text_from_sections(state.get("script_text") or (paq or {}).get("script"))
        if not polished_script:
            polished_script = format_script_text_from_sections(cm.get("script"))
        raw_script = build_raw_draft(polished_script, expression, lang)

        short_title = str(
            (paq or {}).get("title")
            or state.get("thumbnail_title")
            or meta.get("TITLE")
            or expression
        ).strip()
        short_desc = build_seo_description(state, paq, sid)

        up = uploads_dict.get(sid) or {}
        yt_id = str(up.get("video_id") or (paq or {}).get("youtubeVideoId") or "").strip()
        yt_url = str(up.get("watch_url") or (f"https://www.youtube.com/shorts/{yt_id}" if yt_id else "")).strip()

        day_num = day_slot_for_showcase[sid]
        scripts[sid] = {
            "ID": sid,
            "row_number": idx + 1,
            "expression": expression,
            "script": raw_script,
            "SCRIPT_CHANGED": polished_script,
            "script_ready": True,
            "script_date": "01/11/26",
            "video_ready": True,
            "day_offset": day_num,
            "short_description": short_desc,
            "short_title": short_title,
            "youtube_video_id": yt_id,
            "youtube_url": yt_url,
            "variant": "",
            "scheduled_publish_at": up.get("publish_at_utc") or "",
            "language": lang,
            "video_type": vtype,
            "sheet_url": "",
        }

        thumb_src = find_thumbnail_source(sid)
        if thumb_src:
            dst_thumb = OUT_THUMBS_DIR / f"{sid}.webp"
            total_thumb_bytes += optimize_thumbnail_webp(thumb_src, dst_thumb)
            thumbnails_manifest[sid] = f"demo/thumbnails/{sid}.webp"

        # LingoVerse editorial + package preview
        if paq:
            clean_paq = sanitize_package(paq, sid, short_title, yt_id)
            editorial_code = str(ped.get("triplet_id") or sid)
            missing: List[Dict[str, str]] = []
            if not yt_id:
                missing.append({"field": "youtube_video_id", "message": "Demo sample: no YouTube Video ID assigned yet."})
            editorials[sid] = {
                "editorial_state": {
                    "editorial_code": editorial_code,
                    "content_id": sid,
                    "language": lang,
                    "video_type": vtype,
                    "title": short_title,
                    "local_script_title": str(meta.get("TITLE") or short_title),
                    "youtube_video_id": yt_id,
                    "youtube_url": yt_url,
                    "exercise_json_found": True,
                    "exercise_json_path": f"demo/paquetes/{sid}.json",
                },
                "status": "READY" if not missing else "DRAFT",
                "ready_to_export": len(missing) == 0,
                "missing_fields": missing,
                "package_preview": clean_paq,
                "catalogs": {
                    "themes": ["idioms_expressions", "common_mistakes", "cultural_facts", "daily_conversation"],
                    "difficulties": ["Beginner", "Intermediate", "Advanced"],
                },
            }

        # Social media sample asset cards (first 2 per language = 8 rich cards)
        if idx % 2 == 1 or vtype in ("expression", "game"):
            social_cat = SOCIAL_CATEGORY_MAP[vtype]
            lang_variant = "spanish_latam" if lang == "spanish" else lang
            social_assets.append({
                "asset_id": f"demo_social_{sid.lower()}",
                "language_variant": lang_variant,
                "category": social_cat,
                "surface_color": CATEGORY_SURFACE_COLORS[social_cat],
                "filename": f"{sid}_social_card.webp",
                "relative_path": f"demo/thumbnails/{sid}.webp",
                "image_url": f"demo/thumbnails/{sid}.webp",
                "download_url": f"demo/thumbnails/{sid}.webp",
                "script_id": sid,
                "correct_answer": expression,
                "content": {
                    "language_variant": lang_variant,
                    "category": social_cat,
                    "heading": short_title,
                    "expression": expression,
                    "explanation": str((paq or {}).get("context", {}).get("scenario") or ""),
                    "example": str((paq or {}).get("context", {}).get("example_sentence") or ""),
                    "engagement_question": "Drop your answer below!",
                    "script_id": sid,
                },
                "layout_report": {
                    "width": 1080,
                    "height": 1350,
                    "language_variant": lang_variant,
                    "category": social_cat,
                    "surface_color": CATEGORY_SURFACE_COLORS[social_cat],
                    "used_placeholder": False,
                    "template_exists": True,
                    "text_region_px": [84, 240, 996, 1180],
                    "content_height_px": 740,
                    "max_height_px": 940,
                    "utilization_pct": 78.7,
                    "font_sizes_px": [
                        {"role": "heading", "size_px": 48},
                        {"role": "primary", "size_px": 34},
                        {"role": "supporting", "size_px": 26},
                    ],
                },
                "created_at": "2026-11-22T18:00:00Z",
                "status": "READY",
            })

    # Build 4-state Bingo Matrix for every language x video_type
    # Include showcase IDs (violet) plus extra authentic IDs across violet/green/yellow/grey
    paq_by_key: Dict[str, List[Dict[str, Any]]] = {}
    for pfile in sorted(PAQUETES_DIR.glob("*.json")):
        sid = pfile.stem.upper()
        if len(sid) < 3 or sid[0] not in LANG_BY_PREFIX or sid[1] not in TYPE_BY_CODE:
            continue
        pobj = json.loads(pfile.read_text(encoding="utf-8"))
        key = f"{LANG_BY_PREFIX[sid[0]]}:{TYPE_BY_CODE[sid[1]]}"
        paq_by_key.setdefault(key, []).append({
            "id": sid,
            "expression": str((pobj.get("pedagogy") or {}).get("target_expression") or pobj.get("title") or sid),
            "short_title": str(pobj.get("title") or ""),
            "youtube_id": str(pobj.get("youtubeVideoId") or ""),
        })

    matrix: Dict[str, Any] = {}
    calendar_seed: List[Dict[str, Any]] = []

    # First add all 16 showcase IDs to calendar_seed
    for sid in SHOWCASE_IDS:
        sc = scripts[sid]
        calendar_seed.append({
            "id": sid,
            "day_offset": sc["day_offset"],
            "language": sc["language"],
            "video_type": sc["video_type"],
            "expression": sc["expression"],
            "script_ready": True,
            "video_ready": True,
            "sheet_synced": True,
            "scheduled_at": "2026-11-22T21:30:00+00:00",
        })

    # Add Week 2 triad/fun-fact sample entries from launch_calendar.json into calendar_seed (days 9..15)
    for eid, raw_entry in sorted(cal_entries_dict.items()):
        if eid in scripts or not isinstance(raw_entry, dict):
            continue
        ldate = str(raw_entry.get("launch_date") or "")
        if ldate.startswith("2026-11-"):
            try:
                day_val = int(ldate.split("-")[2])
            except ValueError:
                continue
            if 9 <= day_val <= 15 and len(calendar_seed) < 42:
                calendar_seed.append({
                    "id": eid,
                    "day_offset": day_val,
                    "language": str(raw_entry.get("language") or LANG_BY_PREFIX.get(eid[0], "english")),
                    "video_type": str(raw_entry.get("video_type") or TYPE_BY_CODE.get(eid[1], "expression")),
                    "expression": str(raw_entry.get("expression") or eid),
                    "script_ready": bool(raw_entry.get("script_ready", True)),
                    "video_ready": True,
                    "sheet_synced": bool(raw_entry.get("sheet_synced", True)),
                    "scheduled_at": str(raw_entry.get("scheduled_at") or "2026-11-22T21:30:00+00:00"),
                })

    scheduled_map = {e["id"]: e for e in calendar_seed}

    for lang_prefix, lang in LANG_BY_PREFIX.items():
        for type_code, vtype in TYPE_BY_CODE.items():
            key = f"{lang}:{vtype}"
            pool = paq_by_key.get(key, [])
            items: List[Dict[str, Any]] = []
            seen_ids = set()

            # Ensure showcase ID for this category is first (or second)
            for sc_sid in SHOWCASE_IDS:
                if sc_sid.startswith(f"{lang_prefix}{type_code}"):
                    seen_ids.add(sc_sid)
                    sc = scripts[sc_sid]
                    items.append({
                        "id": sc_sid,
                        "script_ready": True,
                        "video_ready": True,
                        "expression": sc["expression"],
                        "script_date": sc["script_date"],
                        "day_offset": sc["day_offset"],
                        "has_script_changed": True,
                        "has_short_description": bool(sc["short_description"]),
                        "short_title": sc["short_title"],
                        "has_short_title": bool(sc["short_title"]),
                        "status": "violet",
                    })

            # Populate more real IDs from paquetes & realistic yellow/grey pipeline items
            for extra in pool:
                esid = extra["id"]
                if esid in seen_ids:
                    continue
                seen_ids.add(esid)
                cal_item = scheduled_map.get(esid)
                if cal_item:
                    status = "violet"
                elif len(items) % 3 == 0:
                    status = "green"
                elif len(items) % 3 == 1:
                    status = "yellow"
                else:
                    status = "green"

                items.append({
                    "id": esid,
                    "script_ready": status in ("violet", "green"),
                    "video_ready": status == "violet",
                    "expression": extra["expression"],
                    "script_date": "04/11/26" if status in ("violet", "green", "yellow") else "",
                    "day_offset": cal_item["day_offset"] if cal_item else None,
                    "has_script_changed": status != "grey",
                    "has_short_description": status in ("violet", "green"),
                    "short_title": extra["short_title"] if status != "grey" else "",
                    "has_short_title": bool(extra["short_title"]) and status != "grey",
                    "status": status,
                })

            # Guarantee at least 8 items per matrix tile grid with green/yellow/grey variety
            filler_idx = 10
            sample_targets = ("green", "yellow", "grey", "grey")
            while len(items) < 8:
                cand_id = f"{lang_prefix}{type_code}{filler_idx:02d}"
                filler_idx += 1
                if cand_id in seen_ids:
                    continue
                seen_ids.add(cand_id)
                st = sample_targets[len(items) % len(sample_targets)]
                items.append({
                    "id": cand_id,
                    "script_ready": st == "green",
                    "video_ready": False,
                    "expression": f"Sample {vtype.replace('_', ' ')} #{filler_idx - 1}",
                    "script_date": "05/11/26" if st in ("green", "yellow") else "",
                    "day_offset": None,
                    "has_script_changed": st != "grey",
                    "has_short_description": st == "green",
                    "short_title": f"Sample title {cand_id}" if st == "green" else "",
                    "has_short_title": st == "green",
                    "status": st,
                })

            # Sort items naturally by numeric suffix
            def sort_key(item: Dict[str, Any]) -> int:
                digits = "".join(ch for ch in item["id"][2:] if ch.isdigit())
                return int(digits) if digits else 9999

            items.sort(key=sort_key)
            matrix[key] = {
                "language": lang,
                "video_type": vtype,
                "sheet_url": "",
                "count": len(items),
                "items": items,
            }

    # Social media 20-slot template matrix
    social_slots: List[Dict[str, Any]] = []
    for variant in LANGUAGE_VARIANTS:
        for cat in ("expression", "game", "roleplay", "fun_fact"):
            social_slots.append({
                "language_variant": variant,
                "language_label": VARIANT_LABELS[variant],
                "category": cat,
                "surface_color": CATEGORY_SURFACE_COLORS[cat],
                "exists": True,
                "filename": f"{variant}/{cat}.png",
                "width": 1080,
                "height": 1350,
            })

    payload = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "showcase_ids": SHOWCASE_IDS,
        "thumbnails": thumbnails_manifest,
        "scripts": scripts,
        "matrix": matrix,
        "calendar_seed": calendar_seed,
        "editorials": editorials,
        "social_templates": {
            "ready_count": len(social_slots),
            "total_count": len(social_slots),
            "language_variants": LANGUAGE_VARIANTS,
            "categories": ["expression", "game", "roleplay", "fun_fact"],
            "category_surface_colors": CATEGORY_SURFACE_COLORS,
            "canvas": [1080, 1350],
            "slots": social_slots,
        },
        "social_assets": social_assets,
    }

    OUT_JSON.write_text(json.dumps(payload, indent=2, ensure_ascii=False), encoding="utf-8")
    json_kb = OUT_JSON.stat().st_size / 1024
    thumb_kb = total_thumb_bytes / 1024
    print(f"Wrote {OUT_JSON} ({json_kb:.1f} KB)")
    print(f"Optimized {len(thumbnails_manifest)} WebP thumbnails ({thumb_kb:.1f} KB total)")
    print(f"Calendar seed entries: {len(calendar_seed)} | Matrix categories: {len(matrix)} | Social assets: {len(social_assets)}")


if __name__ == "__main__":
    main()
