"""
social_media.py — REST API Router for the Standalone Social Media Image Studio (4:5 PNG).
"""

from __future__ import annotations

import base64
import logging
from typing import Optional

# pyrefly: ignore[missing-import]
from fastapi import APIRouter, File, HTTPException, Path, Query, UploadFile
# pyrefly: ignore[missing-import]
from fastapi.responses import FileResponse

from ..core.routing import IdRoutingError
from ..models.schemas import (
    ApiResponse,
    SocialMediaContentPayload,
    SocialMediaGenerateContentRequest,
)
from ..services.gemini_auditor import GeminiAuditorError
from ..services.sheet_service import ScriptNotFoundError, SheetServiceError
from ..services.social_media_config import (
    SocialMediaConfigError,
    social_media_config_service,
)
from ..services.social_media_content_service import social_media_content_service
from ..services.social_media_renderer import (
    SocialMediaLayoutOverflowError,
    SocialMediaRenderError,
    social_media_asset_store,
    social_media_renderer,
)

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/social-media", tags=["Social Media Studio"])


@router.get("/templates/status", response_model=ApiResponse)
def get_social_media_template_status() -> ApiResponse:
    """Returns the 5x4 master template matrix availability and layout configuration summary."""
    data = social_media_config_service.get_template_matrix_status()
    return ApiResponse(
        success=True,
        message=f"Loaded {data['ready_count']}/{data['total_count']} social media master templates.",
        data=data,
    )


@router.post("/templates/{language_variant}/{category}", response_model=ApiResponse)
async def upload_social_media_template(
    language_variant: str = Path(..., description="english | french | spanish_spain | spanish_latam | italian"),
    category: str = Path(..., description="expression | game | roleplay | fun_fact"),
    file: UploadFile = File(...),
) -> ApiResponse:
    """Uploads or replaces a 4:5 master template PNG for a specific (language_variant, category) slot."""
    try:
        raw_bytes = await file.read()
        result = social_media_config_service.save_uploaded_template(
            language_variant=language_variant,
            category=category,
            raw_bytes=raw_bytes,
        )
        return ApiResponse(
            success=True,
            message=f"Saved master template for {result['filename']}.",
            data=result,
        )
    except SocialMediaConfigError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception as exc:
        logger.exception("Unexpected error uploading template: %s", exc)
        raise HTTPException(status_code=500, detail=f"Failed saving master template: {exc}")


@router.post("/generate-content", response_model=ApiResponse)
def generate_social_media_content(payload: SocialMediaGenerateContentRequest) -> ApiResponse:
    """Drafts standalone target-language educational post fields using Gemini (editable before rendering)."""
    try:
        data = social_media_content_service.draft_content(
            language_variant=payload.language_variant,
            category=payload.category,
            topic=payload.topic,
            script_id=payload.script_id,
        )
        return ApiResponse(
            success=True,
            message=f"Generated {data['category']} draft for {data['language_variant']}.",
            data=data,
        )
    except (SocialMediaConfigError, IdRoutingError) as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except ScriptNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except SheetServiceError as exc:
        raise HTTPException(status_code=502, detail=str(exc))
    except GeminiAuditorError as exc:
        raise HTTPException(status_code=502, detail=str(exc))
    except Exception as exc:
        logger.exception("Unexpected social media drafting error: %s", exc)
        raise HTTPException(status_code=500, detail=f"Content drafting failed: {exc}")


@router.post("/preview", response_model=ApiResponse)
def preview_social_media_post(payload: SocialMediaContentPayload) -> ApiResponse:
    """Renders an in-memory 1080x1350 PNG preview without saving to disk."""
    try:
        png_bytes, report = social_media_renderer.render_image(
            payload,
            allow_placeholder=bool(payload.use_placeholder_if_missing),
        )
        encoded = base64.b64encode(png_bytes).decode("ascii")
        return ApiResponse(
            success=True,
            message="Preview rendered successfully.",
            data={
                "image_base64": f"data:image/png;base64,{encoded}",
                "layout_report": report,
                "used_placeholder": report["used_placeholder"],
                "template_exists": report["template_exists"],
            },
        )
    except (SocialMediaLayoutOverflowError, SocialMediaRenderError, SocialMediaConfigError) as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception as exc:
        logger.exception("Unexpected social media preview error: %s", exc)
        raise HTTPException(status_code=500, detail=f"Preview rendering failed: {exc}")


@router.post("/render", response_model=ApiResponse)
def render_and_save_social_media_post(payload: SocialMediaContentPayload) -> ApiResponse:
    """Renders final 1080x1350 PNG using the exact master template and saves into `<variant>/<category>/`."""
    try:
        png_bytes, report = social_media_renderer.render_image(
            payload,
            allow_placeholder=False,
        )
        saved = social_media_asset_store.save_rendered_asset(
            png_bytes=png_bytes,
            payload=payload,
            layout_report=report,
        )
        return ApiResponse(
            success=True,
            message=f"Rendered and saved {saved['relative_path']}.",
            data=saved,
        )
    except (SocialMediaLayoutOverflowError, SocialMediaRenderError, SocialMediaConfigError) as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception as exc:
        logger.exception("Unexpected social media render error: %s", exc)
        raise HTTPException(status_code=500, detail=f"Image rendering failed: {exc}")


@router.get("/assets", response_model=ApiResponse)
def list_social_media_assets(
    language_variant: Optional[str] = Query(None),
    category: Optional[str] = Query(None),
) -> ApiResponse:
    """Lists locally saved social media PNG assets and metadata."""
    assets = social_media_asset_store.list_assets(
        language_variant=language_variant,
        category=category,
    )
    return ApiResponse(
        success=True,
        message=f"Loaded {len(assets)} social media assets.",
        data={"assets": assets},
    )


@router.get("/assets/{asset_id}/image")
def get_social_media_asset_image(
    asset_id: str,
    download: bool = Query(False),
) -> FileResponse:
    """Serves or downloads a rendered 1080x1350 PNG file."""
    rec = social_media_asset_store.get_asset(asset_id)
    file_path = social_media_asset_store.get_asset_file_path(asset_id)
    if not rec or not file_path:
        raise HTTPException(status_code=404, detail=f"Social media asset '{asset_id}' not found.")

    if download:
        return FileResponse(
            path=file_path,
            media_type="image/png",
            filename=rec.get("filename") or f"{asset_id}.png",
        )
    return FileResponse(path=file_path, media_type="image/png")


@router.delete("/assets/{asset_id}", response_model=ApiResponse)
def delete_social_media_asset(asset_id: str) -> ApiResponse:
    """Deletes a locally generated social media image and its metadata record."""
    removed = social_media_asset_store.delete_asset(asset_id)
    if not removed:
        raise HTTPException(status_code=404, detail=f"Social media asset '{asset_id}' not found.")
    return ApiResponse(
        success=True,
        message=f"Deleted social media asset '{asset_id}'.",
        data={"asset_id": asset_id, "deleted": True},
    )
