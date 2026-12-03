"""
social_media_content_service.py — Optional Gemini Educational Post Drafter
for Instagram & Facebook 4:5 Social Media Images (strictly target-language & standalone).
"""

from __future__ import annotations

import json
import logging
from typing import Any, Dict, Tuple

from ..core.routing import parse_and_route_id
from .gemini_auditor import gemini_auditor
from .sheet_service import sheet_service
from .social_media_config import (
    LANGUAGE_VARIANT_LABELS,
    SocialMediaConfigError,
    social_media_config_service,
)

logger = logging.getLogger(__name__)


class SocialMediaContentService:
    """Drafts structured, compact, mobile-readable social media post fields via Gemini."""

    @staticmethod
    def _build_system_prompt(language_variant: str, category: str) -> str:
        variant_guidance = {
            "english": "Write 100% in natural, engaging English.",
            "french": "Write 100% in natural, idiomatic French.",
            "spanish_spain": (
                "Write 100% in natural European Spanish (Spain) — use Spain phrasing/pronouns "
                "(e.g., vosotros / vale / qué guay when natural), NO English translations."
            ),
            "spanish_latam": (
                "Write 100% in natural Latin American Spanish — use LatAm phrasing/pronouns "
                "(ustedes, neutral Latin American vocabulary), NO English translations."
            ),
            "italian": "Write 100% in natural, authentic Italian.",
        }[language_variant]

        category_specs = {
            "expression": (
                'Return JSON with keys: "expression" (concise idiom/phrase, <= 6 words), '
                '"explanation" (clear meaning in target language, <= 20 words), '
                '"example" (short natural example sentence, <= 16 words), '
                '"engagement_question" (short participation prompt in target language, <= 12 words).'
            ),
            "game": (
                'Return JSON with keys: "heading" (short challenge title, <= 5 words), '
                '"question" (quiz prompt or fill-in-the-blank, <= 18 words), '
                '"options" (array of 3 concise answers without A/B/C prefixes, each <= 6 words), '
                '"correct_answer" (exact correct option string — will be hidden from image and saved in metadata only), '
                '"engagement_question" (short participation prompt, <= 10 words). '
                'NEVER reveal correct_answer inside heading, question, or engagement_question.'
            ),
            "roleplay": (
                'Return JSON with keys: "heading" (scenario title e.g. AT A COFFEE SHOP, <= 6 words), '
                '"dialogue" (array of 3 objects {"speaker": "A"|"B"|role, "line": "<= 14 words"}), '
                '"prompt_gap" (short incomplete turn or contextual prompt, <= 12 words), '
                '"engagement_question" (short response prompt, <= 10 words).'
            ),
            "fun_fact": (
                'Return JSON with keys: "heading" (curiosity hook, <= 6 words), '
                '"fact" (surprising linguistic/cultural fact in target language, <= 24 words), '
                '"additional_context" (optional crisp nuance, <= 16 words), '
                '"engagement_question" (short participation prompt, <= 10 words).'
            ),
        }[category]

        return (
            "You are crafting a standalone educational social media post for Instagram & Facebook (4:5 card).\n"
            f"Target Language Variant: {LANGUAGE_VARIANT_LABELS[language_variant]}\n"
            f"Category: {category.upper()}\n\n"
            "STRICT RULES:\n"
            f"1. {variant_guidance}\n"
            "2. Our audience already knows some of the language — avoid unnecessary bilingual translations.\n"
            "3. Keep every field compact and scannable on mobile phones so it renders comfortably without overflowing.\n"
            "4. NEVER include brand names, YouTube mentions, channel names, emojis spam, subscribe CTAs, or hashtags.\n"
            f"5. {category_specs}\n"
            "6. Output ONLY a single valid JSON object with no surrounding markdown or commentary."
        )

    def draft_content(
        self,
        language_variant: str,
        category: str,
        topic: str = "",
        script_id: str = "",
    ) -> Dict[str, Any]:
        variant = social_media_config_service.normalize_variant(language_variant)
        cat = social_media_config_service.normalize_category(category)

        clean_script_id = str(script_id or "").strip().upper()
        script_context = ""
        if clean_script_id:
            parsed = parse_and_route_id(clean_script_id)
            rec = sheet_service.fetch_script_by_id(parsed.canonical_id)
            body_text = (rec.SCRIPT_CHANGED or rec.script or "").strip()
            script_context = (
                f"\nSource Sheet Script ({rec.ID}, expression='{rec.expression}'):\n"
                f"{body_text}\n"
                "Adapt this linguistic lesson into a clean standalone Instagram/Facebook post for the requested language variant and category."
            )

        clean_topic = str(topic or "").strip()
        if not clean_topic and not script_context:
            clean_topic = f"a genuinely useful everyday {cat.replace('_', ' ')} for intermediate learners"

        user_prompt = (
            f"Create an engaging, standalone {LANGUAGE_VARIANT_LABELS[variant]} educational post "
            f"for category {cat.upper()} about: {clean_topic or 'the provided script context'}."
            f"{script_context}"
        )

        system_prompt = self._build_system_prompt(variant, cat)
        parsed_result: Dict[str, Any] = {}

        def _validate_json(text: str, finish_reason: str) -> Tuple[bool, str]:
            nonlocal parsed_result
            if finish_reason == "MAX_TOKENS":
                return False, "Output truncated at MAX_TOKENS"
            try:
                data = json.loads(text)
            except json.JSONDecodeError as exc:
                return False, f"Invalid JSON returned: {exc}"
            if not isinstance(data, dict):
                return False, "Expected a JSON object"

            if cat == "expression":
                if not str(data.get("expression") or "").strip() or not str(data.get("explanation") or "").strip():
                    return False, "EXPRESSION JSON must include non-empty expression and explanation"
            elif cat == "game":
                opts = data.get("options") or []
                if (
                    not str(data.get("heading") or "").strip()
                    or not str(data.get("question") or "").strip()
                    or not isinstance(opts, list)
                    or len([o for o in opts if str(o).strip()]) < 2
                ):
                    return False, "GAME JSON must include heading, question, and >= 2 options"
            elif cat == "roleplay":
                dlg = data.get("dialogue") or []
                if (
                    not str(data.get("heading") or "").strip()
                    or not isinstance(dlg, list)
                    or len(dlg) < 2
                ):
                    return False, "ROLEPLAY JSON must include heading and >= 2 dialogue turns"
            elif cat == "fun_fact":
                if not str(data.get("heading") or "").strip() or not str(data.get("fact") or "").strip():
                    return False, "FUN_FACT JSON must include heading and fact"

            parsed_result = data
            return True, "Valid"

        _, _, model_used = gemini_auditor.execute_with_audit(
            system_prompt=system_prompt,
            user_prompt=user_prompt,
            validator_fn=_validate_json,
            script_id=clean_script_id or f"SM_{cat.upper()}",
            max_output_tokens=1000,
            base_temperature=0.8,
        )

        if not parsed_result:
            raise SocialMediaConfigError("Gemini failed to produce valid structured JSON.")

        return {
            "language_variant": variant,
            "category": cat,
            "script_id": clean_script_id,
            "model_used": model_used,
            "heading": str(parsed_result.get("heading") or ""),
            "expression": str(parsed_result.get("expression") or ""),
            "explanation": str(parsed_result.get("explanation") or ""),
            "example": str(parsed_result.get("example") or ""),
            "question": str(parsed_result.get("question") or ""),
            "options": [str(o) for o in (parsed_result.get("options") or [])[:4]],
            "correct_answer": str(parsed_result.get("correct_answer") or ""),
            "dialogue": [
                {
                    "speaker": str(turn.get("speaker") or "A"),
                    "line": str(turn.get("line") or ""),
                }
                for turn in (parsed_result.get("dialogue") or [])
                if isinstance(turn, dict) and str(turn.get("line") or "").strip()
            ],
            "prompt_gap": str(parsed_result.get("prompt_gap") or ""),
            "fact": str(parsed_result.get("fact") or ""),
            "additional_context": str(parsed_result.get("additional_context") or ""),
            "engagement_question": str(parsed_result.get("engagement_question") or ""),
        }


social_media_content_service = SocialMediaContentService()
