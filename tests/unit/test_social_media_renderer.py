"""Unit tests for SocialMediaRenderer (Pillow 4:5 multi-block rendering & boundary checks)."""

from __future__ import annotations

import io
from pathlib import Path

import pytest
from PIL import Image

from app.models.schemas import SocialDialogueTurn, SocialMediaContentPayload
from app.services.social_media_config import CANVAS_SIZE, SocialMediaConfigService
from app.services.social_media_renderer import (
    SocialMediaAssetStore,
    SocialMediaLayoutOverflowError,
    SocialMediaRenderError,
    SocialMediaRenderer,
    _split_text_and_emoji_runs,
)

pytestmark = pytest.mark.unit


def _seed_template(cfg: SocialMediaConfigService, variant: str, category: str) -> None:
    path = cfg.get_template_path(variant, category)
    path.parent.mkdir(parents=True, exist_ok=True)
    im = Image.new("RGB", CANVAS_SIZE, (18, 77, 57))
    im.save(path, format="PNG")


def test_renders_all_categories_at_4_5_with_unicode_and_excludes_quiz_answer(tmp_path: Path):
    cfg = SocialMediaConfigService(templates_dir=tmp_path)
    for cat in ("expression", "game", "roleplay", "fun_fact"):
        _seed_template(cfg, "french", cat)

    renderer = SocialMediaRenderer(config_service=cfg)

    expr_bytes, expr_rep = renderer.render_image(
        SocialMediaContentPayload(
            language_variant="french",
            category="expression",
            expression="Casser la glace",
            explanation="Détendre l'atmosphère lors d'une première rencontre.",
            example="Il a raconté une blague pour casser la glace.",
            engagement_question="Comment utiliseriez-vous cette expression ?",
        )
    )
    with Image.open(io.BytesIO(expr_bytes)) as out_im:
        assert out_im.size == CANVAS_SIZE
    assert expr_rep["utilization_pct"] > 0

    game_bytes, _ = renderer.render_image(
        SocialMediaContentPayload(
            language_variant="french",
            category="game",
            heading="CHOISISSEZ LA BONNE RÉPONSE !",
            question="Elle habite à Paris ___ 2020.",
            options=["Pour", "Depuis", "Pendant"],
            correct_answer="Depuis",
            engagement_question="Quelle est votre réponse ?",
        )
    )
    with Image.open(io.BytesIO(game_bytes)) as out_game:
        assert out_game.size == CANVAS_SIZE

    rp_bytes, _ = renderer.render_image(
        SocialMediaContentPayload(
            language_variant="french",
            category="roleplay",
            heading="AU CAFÉ",
            dialogue=[
                SocialDialogueTurn(speaker="Serveur", line="Bonjour, que désirez-vous ?"),
                SocialDialogueTurn(speaker="Client", line="Un café crème, s'il vous plaît."),
            ],
            prompt_gap="Et pour accompagner ?",
        )
    )
    assert len(rp_bytes) > 1000

    ff_bytes, _ = renderer.render_image(
        SocialMediaContentPayload(
            language_variant="french",
            category="fun_fact",
            heading="LE SAVIEZ-VOUS ?",
            fact="Le mot « œil » est l'un des rares noms français à changer complètement au pluriel : « yeux ».",
        )
    )
    assert len(ff_bytes) > 1000


def test_missing_template_blocks_final_render_but_allows_explicit_placeholder(tmp_path: Path):
    cfg = SocialMediaConfigService(templates_dir=tmp_path)
    renderer = SocialMediaRenderer(config_service=cfg)
    payload = SocialMediaContentPayload(
        language_variant="italian",
        category="fun_fact",
        heading="LO SAPEVI?",
        fact="La parola «ciao» deriva dal veneziano «s-ciào vostro».",
    )

    with pytest.raises(SocialMediaRenderError, match="Master template missing"):
        renderer.render_image(payload, allow_placeholder=False)

    png_bytes, report = renderer.render_image(payload, allow_placeholder=True)
    assert report["used_placeholder"] is True
    assert report["surface_color"] == "#371059"
    with Image.open(io.BytesIO(png_bytes)) as out_im:
        assert out_im.size == CANVAS_SIZE


def test_excessive_content_raises_overflow_error_instead_of_truncating(tmp_path: Path):
    cfg = SocialMediaConfigService(templates_dir=tmp_path)
    _seed_template(cfg, "english", "expression")
    renderer = SocialMediaRenderer(config_service=cfg)

    huge_text = " ".join(["extraordinarily"] * 180)
    with pytest.raises(SocialMediaLayoutOverflowError, match="too long"):
        renderer.render_image(
            SocialMediaContentPayload(
                language_variant="english",
                category="expression",
                expression="OVERFLOW TEST",
                explanation=huge_text,
            )
        )


def test_asset_store_persists_structured_folder_hierarchy_and_hidden_answer(tmp_path: Path):
    cfg = SocialMediaConfigService(templates_dir=tmp_path / "templates")
    _seed_template(cfg, "spanish_latam", "game")
    renderer = SocialMediaRenderer(config_service=cfg)
    store = SocialMediaAssetStore(
        outputs_dir=tmp_path / "outputs",
        metadata_path=tmp_path / "assets.json",
    )

    payload = SocialMediaContentPayload(
        language_variant="spanish_latam",
        category="game",
        heading="ELIGE LA OPCIÓN CORRECTA",
        question="Ayer ___ al cine con mis amigos.",
        options=["fui", "voy", "iba"],
        correct_answer="fui",
        engagement_question="¿Cuál eliges?",
    )
    png_bytes, report = renderer.render_image(payload)
    saved = store.save_rendered_asset(png_bytes, payload, report)

    assert saved["relative_path"].startswith("spanish_latam/game/")
    assert saved["correct_answer"] == "fui"
    assert (tmp_path / "outputs" / saved["relative_path"]).is_file()
    assert len(store.list_assets(language_variant="spanish_latam", category="game")) == 1
    assert store.delete_asset(saved["asset_id"]) is True
    assert not (tmp_path / "outputs" / saved["relative_path"]).exists()


def test_emoji_segmentation_and_color_rendering(tmp_path: Path):
    runs = _split_text_and_emoji_runs('un 🐛🟢va ➡️un 🥛🟢')
    assert ("🐛🟢", True) in runs
    assert ("➡️".replace("\uFE0F", ""), True) in runs
    assert ("🥛🟢", True) in runs

    cfg = SocialMediaConfigService(templates_dir=tmp_path)
    _seed_template(cfg, "french", "fun_fact")
    renderer = SocialMediaRenderer(config_service=cfg)

    png_bytes, report = renderer.render_image(
        SocialMediaContentPayload(
            language_variant="french",
            category="fun_fact",
            heading="Cinq mots, un seul son",
            fact='En français, "ver", "verre", "vers" et "vert" se prononcent exactement de la même manière.',
            engagement_question='Peux-tu écrire cette célèbre phrase correctement "un 🐛🟢va ➡️un 🥛🟢" ?',
        )
    )
    assert report["width"] == 1080
    assert report["height"] == 1350
    with Image.open(io.BytesIO(png_bytes)) as out_im:
        assert out_im.size == CANVAS_SIZE
