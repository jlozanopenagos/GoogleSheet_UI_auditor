"""
lingoverse_export_service.py — Exercise JSON Enrichment Manager for Tito's LingoVerse App.

Loads the external exercise JSON specification (`<exercise_exports_dir>/<language>/<video_type>/<ID>_exercise.json`),
preserves every original field (including `pedagogy`, `context`, `script` with its untouched local
`script.title`, and `exercise_config`) and uppercase `id`, and injects ONLY:
  - `title`: published YouTube Short title (via YouTube oEmbed, with Column J fallback)
  - `youtubeVideoId`: YouTube Short video ID (from Sheets Column K or upload history)

Exports individual `paquetes/<ID>.json` files plus a combined `batch.json` array.
"""

from __future__ import annotations

import copy
import json
import logging
import re
import threading
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import requests

from ..core.config import settings
from ..models.schemas import LingoVerseEditorialUpdateRequest, ScriptRecord

logger = logging.getLogger(__name__)

YOUTUBE_VIDEO_ID_REGEX = re.compile(r"^[A-Za-z0-9_-]{6,20}$")
YOUTUBE_URL_ID_REGEX = re.compile(
    r"(?:youtu\.be/|youtube\.com/(?:watch\?v=|shorts/|embed/))([A-Za-z0-9_-]{6,20})",
    re.IGNORECASE,
)

DEFAULT_DATA_DIR = Path(__file__).resolve().parent.parent.parent / "data"


class LingoVerseExportError(ValueError):
    """Raised when LingoVerse export inputs violate schema rules."""


def _clean_text(val: Any) -> str:
    return str(val or "").strip()


def extract_youtube_video_id(raw_value: Any) -> str:
    """Extracts a clean YouTube video ID from an ID string or YouTube Shorts/watch URL."""
    clean = _clean_text(raw_value)
    if not clean:
        return ""
    m = YOUTUBE_URL_ID_REGEX.search(clean)
    if m:
        return m.group(1)
    return clean


class LingoVerseExportService:
    """Enriches external `*_exercise.json` files with `title` (YouTube Short title) and `youtubeVideoId`."""

    def __init__(
        self,
        editorial_path: Optional[Path] = None,
        exports_dir: Optional[Path] = None,
        exercise_exports_dir: Optional[Path] = None,
    ):
        self.editorial_path = Path(editorial_path) if editorial_path else DEFAULT_DATA_DIR / "lingoverse_editorial.json"
        self.exports_dir = Path(exports_dir) if exports_dir else DEFAULT_DATA_DIR / "lingoverse_exports"
        self._exercise_exports_override: Optional[Path] = (
            Path(exercise_exports_dir) if exercise_exports_dir is not None else None
        )
        self._lock = threading.RLock()
        self._editorial: Dict[str, Dict[str, Any]] = {}
        self._oembed_cache: Dict[str, str] = {}
        self._load_all()

    @property
    def exercise_exports_dir(self) -> Path:
        if self._exercise_exports_override is not None:
            return self._exercise_exports_override
        return Path(settings.exercise_exports_dir)

    def _load_all(self) -> None:
        with self._lock:
            if self.editorial_path.is_file():
                try:
                    raw_ed = json.loads(self.editorial_path.read_text(encoding="utf-8"))
                    items = raw_ed.get("items", {}) if isinstance(raw_ed, dict) else {}
                    self._editorial = items if isinstance(items, dict) else {}
                except Exception:
                    self._editorial = {}
            else:
                self._editorial = {}

    def _save_editorial(self) -> None:
        with self._lock:
            self.editorial_path.parent.mkdir(parents=True, exist_ok=True)
            payload = {
                "version": "3.0",
                "items": {k: self._editorial[k] for k in sorted(self._editorial.keys())},
            }
            self.editorial_path.write_text(
                json.dumps(payload, indent=2, ensure_ascii=False) + "\n",
                encoding="utf-8",
            )

    def find_exercise_json_path(
        self,
        canonical_id: str,
        language: str,
        video_type: str,
    ) -> Optional[Path]:
        """Finds `<exercise_exports_dir>/<language>/<video_type>/<ID>_exercise.json` with recursive fallback."""
        root = self.exercise_exports_dir
        if not root.is_dir():
            return None
        cid = _clean_text(canonical_id).upper()
        lang_clean = _clean_text(language).lower()
        vtype_clean = _clean_text(video_type).lower()
        filename = f"{cid}_exercise.json"

        direct = root / lang_clean / vtype_clean / filename
        if direct.is_file():
            return direct

        for cand in root.rglob(filename):
            if cand.is_file():
                return cand
        return None

    def load_exercise_json(
        self,
        canonical_id: str,
        language: str,
        video_type: str,
    ) -> Tuple[Optional[Dict[str, Any]], str]:
        """Loads and parses `<ID>_exercise.json` as a dict, returning `(data, path_str)`."""
        path = self.find_exercise_json_path(canonical_id, language, video_type)
        if not path:
            return None, ""
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
            if not isinstance(data, dict):
                return None, str(path)
            return data, str(path)
        except Exception as exc:
            logger.warning("Failed reading base exercise JSON '%s': %s", path, exc)
            return None, str(path)

    def fetch_youtube_short_title(self, video_id: str) -> str:
        """
        Fetches the real published YouTube Short title via YouTube oEmbed (zero API quota).
        Returns cached value if available, or `""` cleanly on offline/blocked/error responses.
        """
        vid = extract_youtube_video_id(video_id)
        if not vid or not YOUTUBE_VIDEO_ID_REGEX.match(vid):
            return ""
        with self._lock:
            if vid in self._oembed_cache:
                return self._oembed_cache[vid]

        try:
            resp = requests.get(
                "https://www.youtube.com/oembed",
                params={"url": f"https://www.youtube.com/shorts/{vid}", "format": "json"},
                timeout=8,
            )
            if resp.status_code == 200:
                raw_title = _clean_text((resp.json() or {}).get("title"))
                if raw_title:
                    with self._lock:
                        self._oembed_cache[vid] = raw_title
                    return raw_title
        except Exception as exc:
            logger.debug("YouTube oEmbed title lookup skipped/failed for %s: %s", vid, exc)
        return ""

    # ------------------------------------------------------------------
    # State Merging, Validation & Enriched Exercise JSON Builder
    # ------------------------------------------------------------------

    def _build_initial_editorial_state(
        self,
        record: ScriptRecord,
        upload_record: Optional[Dict[str, Any]] = None,
    ) -> Tuple[Dict[str, Any], Optional[Dict[str, Any]]]:
        cid = record.ID.strip().upper()
        base_json, base_path = self.load_exercise_json(cid, record.language, record.video_type)

        yt_video_id = extract_youtube_video_id(record.youtube_video_id)
        if not yt_video_id and upload_record:
            yt_video_id = extract_youtube_video_id(upload_record.get("video_id"))

        yt_url = _clean_text(record.youtube_url)
        if not yt_url and upload_record:
            yt_url = _clean_text(upload_record.get("youtube_url") or upload_record.get("watch_url"))
        if not yt_url and yt_video_id:
            yt_url = f"https://www.youtube.com/shorts/{yt_video_id}"

        # Resolve YouTube Short title strictly (never fall back to local `script.title` because
        # the YouTube Short title differs from the local working title).
        yt_title = ""
        if yt_video_id:
            yt_title = self.fetch_youtube_short_title(yt_video_id)
        if not yt_title and upload_record:
            yt_title = _clean_text(upload_record.get("title"))
        if not yt_title:
            yt_title = _clean_text(record.short_title)

        local_script_title = ""
        if base_json and isinstance(base_json.get("script"), dict):
            local_script_title = _clean_text(base_json["script"].get("title"))

        lang_display = (
            _clean_text(base_json.get("language")) if base_json else record.language.capitalize()
        )
        vtype_display = (
            _clean_text(base_json.get("video_type")) if base_json else record.video_type.upper()
        )

        state = {
            "editorial_code": cid,
            "content_id": cid,
            "language": lang_display,
            "video_type": vtype_display,
            "title": yt_title,
            "local_script_title": local_script_title,
            "youtube_video_id": yt_video_id,
            "youtube_url": yt_url,
            "exercise_json_found": base_json is not None,
            "exercise_json_path": base_path,
        }
        return state, base_json

    def get_merged_state(
        self,
        record: ScriptRecord,
        upload_record: Optional[Dict[str, Any]] = None,
        channel_id: str = "",
    ) -> Dict[str, Any]:
        _ = channel_id
        cid = record.ID.strip().upper()
        base, base_json = self._build_initial_editorial_state(record, upload_record=upload_record)
        with self._lock:
            saved = copy.deepcopy(self._editorial.get(cid))

        if isinstance(saved, dict):
            saved_title = _clean_text(saved.get("title"))
            if saved_title:
                base["title"] = saved_title
            saved_vid = extract_youtube_video_id(saved.get("youtube_video_id"))
            if saved_vid and (not base["youtube_video_id"] or saved.get("youtube_video_id")):
                base["youtube_video_id"] = saved_vid
            saved_url = _clean_text(saved.get("youtube_url"))
            if saved_url:
                base["youtube_url"] = saved_url
            elif base["youtube_video_id"]:
                base["youtube_url"] = f"https://www.youtube.com/shorts/{base['youtube_video_id']}"

        package, missing_fields = self.validate_and_build_package(base, base_json=base_json)
        return {
            "editorial_state": base,
            "status": "READY" if not missing_fields else "DRAFT",
            "ready_to_export": len(missing_fields) == 0,
            "missing_fields": missing_fields,
            "package_preview": package,
            "catalogs": {},
        }

    def save_editorial_state(
        self,
        record: ScriptRecord,
        update: LingoVerseEditorialUpdateRequest,
        upload_record: Optional[Dict[str, Any]] = None,
        channel_id: str = "",
    ) -> Dict[str, Any]:
        cid = record.ID.strip().upper()
        merged_before = self.get_merged_state(record, upload_record=upload_record, channel_id=channel_id)
        state = copy.deepcopy(merged_before["editorial_state"])

        if update.title is not None:
            state["title"] = _clean_text(update.title)
        if update.youtube_video_id is not None:
            vid = extract_youtube_video_id(update.youtube_video_id)
            state["youtube_video_id"] = vid
            if vid and not update.youtube_url:
                state["youtube_url"] = f"https://www.youtube.com/shorts/{vid}"
        if update.youtube_url is not None:
            state["youtube_url"] = _clean_text(update.youtube_url)

        with self._lock:
            self._editorial[cid] = {
                "title": state["title"],
                "youtube_video_id": state["youtube_video_id"],
                "youtube_url": state["youtube_url"],
            }
            self._save_editorial()

        return self.get_merged_state(record, upload_record=upload_record, channel_id=channel_id)

    def validate_and_build_package(
        self,
        state: Dict[str, Any],
        base_json: Optional[Dict[str, Any]] = None,
    ) -> Tuple[Dict[str, Any], List[Dict[str, str]]]:
        """
        Validates required enrichment fields (`exercise_json`, `youtubeVideoId`, `title`)
        and builds the full enriched exercise JSON preserving every original property
        plus top-level `title` and `youtubeVideoId`.
        """
        missing: List[Dict[str, str]] = []

        def add_err(field: str, message: str) -> None:
            missing.append({"field": field, "message": message})

        editorial_code = _clean_text(state.get("editorial_code")).upper()
        title = _clean_text(state.get("title"))
        yt_video_id = extract_youtube_video_id(state.get("youtube_video_id"))

        if not base_json:
            add_err(
                "exercise_json",
                f"No se encontró el archivo base '{editorial_code}_exercise.json' en '{self.exercise_exports_dir}'.",
            )

        if not yt_video_id:
            add_err("youtubeVideoId", "Falta `youtubeVideoId` (ID de YouTube del Short, ej. vx6LmScBjms).")
        elif not YOUTUBE_VIDEO_ID_REGEX.match(yt_video_id):
            add_err(
                "youtubeVideoId",
                f"`youtubeVideoId` '{yt_video_id}' inválido (solo el ID de YouTube, nunca una URL).",
            )
        elif yt_video_id.lower() == editorial_code.lower():
            add_err("youtubeVideoId", "`youtubeVideoId` no puede ser igual al código editorial local.")

        if not title:
            add_err(
                "title",
                "Falta `title` (título publicado del Short en YouTube; distinto de script.title local).",
            )

        if base_json:
            out_id = _clean_text(base_json.get("id") or editorial_code).upper()
            enriched: Dict[str, Any] = {
                "id": out_id,
                "language": base_json.get("language"),
                "video_type": base_json.get("video_type"),
                "title": title,
                "youtubeVideoId": yt_video_id,
            }
            for k, v in base_json.items():
                if k not in enriched:
                    enriched[k] = copy.deepcopy(v)
        else:
            enriched = {
                "id": editorial_code,
                "language": state.get("language", ""),
                "video_type": state.get("video_type", ""),
                "title": title,
                "youtubeVideoId": yt_video_id,
            }

        return enriched, missing

    def write_batch_export(self, packages: List[Dict[str, Any]]) -> Path:
        """Writes the combined `batch.json` array file under `exports_dir`."""
        self.exports_dir.mkdir(parents=True, exist_ok=True)
        batch_file = self.exports_dir / "batch.json"
        batch_file.write_text(
            json.dumps(packages, indent=2, ensure_ascii=False) + "\n",
            encoding="utf-8",
        )
        return batch_file

    def rebuild_batch_from_paquetes(self) -> Optional[Path]:
        """Rebuilds `batch.json` from all JSON files currently in `paquetes/`."""
        paquetes_dir = self.exports_dir / "paquetes"
        if not paquetes_dir.is_dir():
            return None
        items: List[Dict[str, Any]] = []
        for f in sorted(paquetes_dir.glob("*.json")):
            try:
                data = json.loads(f.read_text(encoding="utf-8"))
                if isinstance(data, dict):
                    items.append(data)
            except Exception:
                continue
        if not items:
            return None
        return self.write_batch_export(items)

    def export_package(
        self,
        record: ScriptRecord,
        upload_record: Optional[Dict[str, Any]] = None,
        channel_id: str = "",
        rebuild_batch: bool = True,
    ) -> Dict[str, Any]:
        """Writes `paquetes/<ID>.json` locally when all required fields pass validation."""
        merged = self.get_merged_state(record, upload_record=upload_record, channel_id=channel_id)
        if not merged["ready_to_export"]:
            return {
                "exported": False,
                "status": "DRAFT",
                "content_id": merged["editorial_state"]["content_id"],
                "editorial_code": merged["editorial_state"]["editorial_code"],
                "missing_fields": merged["missing_fields"],
                "package_path": "",
                "package": merged["package_preview"],
            }

        pkg = merged["package_preview"]
        paquetes_dir = self.exports_dir / "paquetes"
        paquetes_dir.mkdir(parents=True, exist_ok=True)
        package_file = paquetes_dir / f"{pkg['id']}.json"
        package_file.write_text(
            json.dumps(pkg, indent=2, ensure_ascii=False) + "\n",
            encoding="utf-8",
        )
        if rebuild_batch:
            self.rebuild_batch_from_paquetes()

        return {
            "exported": True,
            "status": "READY",
            "content_id": pkg["id"],
            "editorial_code": merged["editorial_state"]["editorial_code"],
            "missing_fields": [],
            "package_path": str(package_file),
            "package": pkg,
        }

    def get_exported_package_path(self, script_id: str) -> Optional[Path]:
        clean_upper = script_id.strip().upper()
        clean_lower = script_id.strip().lower()
        root = self.exports_dir.resolve()
        for name in (f"{clean_upper}.json", f"{clean_lower}.json"):
            candidate = (self.exports_dir / "paquetes" / name).resolve()
            if candidate.is_relative_to(root) and candidate.is_file():
                return candidate
        return None

    def get_batch_export_path(self) -> Optional[Path]:
        candidate = (self.exports_dir / "batch.json").resolve()
        if candidate.is_relative_to(self.exports_dir.resolve()) and candidate.is_file():
            return candidate
        return None


lingoverse_export_service = LingoVerseExportService()
