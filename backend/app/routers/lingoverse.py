"""
lingoverse.py — REST API Router for Enriching Exercise JSON Packages (`*_exercise.json`)
with YouTube Short `title` & `youtubeVideoId` and Exporting `paquetes/<ID>.json` + `batch.json`.
"""

from __future__ import annotations

import logging
from typing import Any, Dict, List

# pyrefly: ignore[missing-import]
from fastapi import APIRouter, HTTPException, Path
# pyrefly: ignore[missing-import]
from fastapi.responses import FileResponse

from ..core.routing import IdRoutingError, parse_and_route_id
from ..models.schemas import (
    ApiResponse,
    LingoVerseBatchExportRequest,
    LingoVerseEditorialUpdateRequest,
)
from ..services.lingoverse_export_service import lingoverse_export_service
from ..services.sheet_service import ScriptNotFoundError, SheetServiceError, sheet_service
from ..services.youtube_upload_service import youtube_upload_service

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/lingoverse", tags=["LingoVerse Export"])


@router.get("/editorial/{script_id}", response_model=ApiResponse)
def get_lingoverse_editorial_state(
    script_id: str = Path(..., description="Canonical script ID e.g. EE01"),
) -> ApiResponse:
    """Loads Sheet metadata, `<ID>_exercise.json` base structure, YouTube ID, and oEmbed Short title."""
    try:
        parsed = parse_and_route_id(script_id)
        record = sheet_service.fetch_script_by_id(parsed.canonical_id)
    except IdRoutingError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except ScriptNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except SheetServiceError as exc:
        raise HTTPException(status_code=502, detail=str(exc))

    upload_rec = youtube_upload_service.get_upload_record(record.ID)
    merged = lingoverse_export_service.get_merged_state(
        record=record,
        upload_record=upload_rec,
    )
    return ApiResponse(
        success=True,
        message=f"Loaded LingoVerse exercise export state for {record.ID}.",
        data={
            "record": record.model_dump(),
            **merged,
        },
    )


@router.put("/editorial/{script_id}", response_model=ApiResponse)
def save_lingoverse_editorial_state(
    payload: LingoVerseEditorialUpdateRequest,
    script_id: str = Path(..., description="Canonical script ID e.g. EE01"),
) -> ApiResponse:
    """Saves YouTube Short `title` and `youtubeVideoId` overrides locally (and optionally syncs Sheets Col K/L)."""
    try:
        parsed = parse_and_route_id(script_id)
        record = sheet_service.fetch_script_by_id(parsed.canonical_id)
    except IdRoutingError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except ScriptNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except SheetServiceError as exc:
        raise HTTPException(status_code=502, detail=str(exc))

    upload_rec = youtube_upload_service.get_upload_record(record.ID)
    merged = lingoverse_export_service.save_editorial_state(
        record=record,
        update=payload,
        upload_record=upload_rec,
    )

    sheet_sync_warning = ""
    if payload.sync_sheet:
        st = merged["editorial_state"]
        try:
            sheet_service.update_youtube_meta(
                script_id=record.ID,
                youtube_video_id=st.get("youtube_video_id"),
                youtube_url=st.get("youtube_url"),
            )
        except SheetServiceError as exc:
            sheet_sync_warning = str(exc)

    return ApiResponse(
        success=True,
        message=f"Saved LingoVerse package settings for {record.ID}.",
        data={
            **merged,
            "sheet_sync_warning": sheet_sync_warning,
        },
    )


@router.post("/export/{script_id}", response_model=ApiResponse)
def export_for_lingoverse(
    script_id: str = Path(..., description="Canonical script ID e.g. EE01"),
) -> ApiResponse:
    """Validates and writes enriched `paquetes/<ID>.json` locally and updates `batch.json`."""
    try:
        parsed = parse_and_route_id(script_id)
        record = sheet_service.fetch_script_by_id(parsed.canonical_id)
    except IdRoutingError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except ScriptNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except SheetServiceError as exc:
        raise HTTPException(status_code=502, detail=str(exc))

    upload_rec = youtube_upload_service.get_upload_record(record.ID)
    result = lingoverse_export_service.export_package(
        record=record,
        upload_record=upload_rec,
        rebuild_batch=True,
    )
    msg = (
        f"Exportado paquetes/{result['content_id']}.json para Tito's LingoVerse app."
        if result["exported"]
        else f"{record.ID} quedó como borrador: faltan {len(result['missing_fields'])} campo(s)."
    )
    return ApiResponse(
        success=True,
        message=msg,
        data=result,
    )


@router.post("/batch-export", response_model=ApiResponse)
def batch_export_for_lingoverse(payload: LingoVerseBatchExportRequest) -> ApiResponse:
    """Exports enriched `paquetes/<ID>.json` files and writes combined `batch.json`."""
    raw_ids = [str(s or "").strip().upper() for s in payload.script_ids if str(s or "").strip()]
    if not raw_ids:
        raise HTTPException(status_code=400, detail="Provide at least one canonical script ID.")

    unique_ids: List[str] = list(dict.fromkeys(raw_ids))
    exported: List[Dict[str, Any]] = []
    drafts: List[Dict[str, Any]] = []
    errors: List[Dict[str, str]] = []

    for sid in unique_ids:
        try:
            parsed = parse_and_route_id(sid)
            record = sheet_service.fetch_script_by_id(parsed.canonical_id)
            upload_rec = youtube_upload_service.get_upload_record(record.ID)
            res = lingoverse_export_service.export_package(
                record=record,
                upload_record=upload_rec,
                rebuild_batch=False,
            )
            if res["exported"]:
                exported.append({"script_id": record.ID, "content_id": res["content_id"], "package": res["package"]})
            else:
                drafts.append({"script_id": record.ID, "missing_fields": res["missing_fields"]})
        except Exception as exc:
            errors.append({"script_id": sid, "error": str(exc)})

    batch_path = ""
    if exported:
        batch_path = str(lingoverse_export_service.write_batch_export([item["package"] for item in exported]))

    return ApiResponse(
        success=True,
        message=(
            f"Exportados {len(exported)} paquete(s) en paquetes/ + batch.json"
            + (f" ({len(drafts)} pendientes, {len(errors)} con error)." if (drafts or errors) else ".")
        ),
        data={
            "exported_count": len(exported),
            "draft_count": len(drafts),
            "error_count": len(errors),
            "batch_path": batch_path,
            "exported": exported,
            "drafts": drafts,
            "errors": errors,
        },
    )


@router.get("/export/{script_id}/download")
def download_lingoverse_package(script_id: str) -> FileResponse:
    """Downloads the exported `paquetes/<ID>.json` package file."""
    path = lingoverse_export_service.get_exported_package_path(script_id)
    if not path:
        raise HTTPException(
            status_code=404,
            detail=f"Exported package for '{script_id.upper()}.json' not found yet. Export it first.",
        )
    return FileResponse(path=path, media_type="application/json", filename=path.name)


@router.get("/batch-export/download")
def download_lingoverse_batch() -> FileResponse:
    """Downloads the combined `batch.json` file."""
    path = lingoverse_export_service.get_batch_export_path()
    if not path:
        raise HTTPException(
            status_code=404,
            detail="Combined batch.json not found yet. Run a batch export first.",
        )
    return FileResponse(path=path, media_type="application/json", filename="batch.json")
