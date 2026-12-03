import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { SocialMediaView } from '../views/SocialMediaView';
import * as api from '../services/api';

vi.mock('../services/api', () => ({
  fetchSocialMediaTemplatesStatus: vi.fn(),
  uploadSocialMediaTemplate: vi.fn(),
  generateSocialMediaContent: vi.fn(),
  previewSocialMediaImage: vi.fn(),
  renderSocialMediaImage: vi.fn(),
  fetchSocialMediaAssets: vi.fn(),
  deleteSocialMediaAsset: vi.fn(),
}));

describe('SocialMediaView', () => {
  const onError = vi.fn();
  const onSuccess = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(api.fetchSocialMediaTemplatesStatus).mockResolvedValue({
      ready_count: 19,
      total_count: 20,
      language_variants: ['english', 'french', 'spanish_spain', 'spanish_latam', 'italian'],
      categories: ['expression', 'game', 'roleplay', 'fun_fact'],
      category_surface_colors: {
        expression: '#124D39',
        game: '#082D83',
        roleplay: '#650D2C',
        fun_fact: '#371059',
      },
      canvas: [1080, 1350],
      slots: [
        {
          language_variant: 'english',
          language_label: 'English',
          category: 'expression',
          surface_color: '#124D39',
          exists: true,
          filename: 'english/expression.png',
          width: 1122,
          height: 1402,
        },
        {
          language_variant: 'spanish_latam',
          language_label: 'Spanish (LatAm)',
          category: 'game',
          surface_color: '#082D83',
          exists: true,
          filename: 'spanish_latam/game.png',
          width: 1122,
          height: 1402,
        },
        {
          language_variant: 'italian',
          language_label: 'Italian',
          category: 'fun_fact',
          surface_color: '#371059',
          exists: false,
          filename: 'italian/fun_fact.png',
          width: 0,
          height: 0,
        },
      ],
    });
    vi.mocked(api.fetchSocialMediaAssets).mockResolvedValue({ assets: [] });
  });

  it('switches categories, drafts with Gemini, previews, and saves 4:5 PNG', async () => {
    vi.mocked(api.generateSocialMediaContent).mockResolvedValueOnce({
      language_variant: 'spanish_latam',
      category: 'game',
      heading: '¡ELIGE LA CORRECTA!',
      question: 'Ayer ___ al cine.',
      options: ['fui', 'voy', 'iré'],
      correct_answer: 'fui',
      engagement_question: '¿Cuál eliges?',
      model_used: 'gemini-3.5-flash-lite',
    });

    vi.mocked(api.previewSocialMediaImage).mockResolvedValueOnce({
      image_base64: 'data:image/png;base64,ZmFrZQ==',
      used_placeholder: false,
      template_exists: true,
      layout_report: {
        width: 1080,
        height: 1350,
        language_variant: 'spanish_latam',
        category: 'game',
        surface_color: '#082D83',
        used_placeholder: false,
        template_exists: true,
        text_region_px: [124, 223, 956, 729],
        content_height_px: 340,
        max_height_px: 452,
        utilization_pct: 75.2,
        font_sizes_px: [],
      },
    });

    vi.mocked(api.renderSocialMediaImage).mockResolvedValueOnce({
      asset_id: 'asset-1',
      language_variant: 'spanish_latam',
      category: 'game',
      surface_color: '#082D83',
      filename: '20261202_elige_asset1.png',
      relative_path: 'spanish_latam/game/20261202_elige_asset1.png',
      image_url: '/api/social-media/assets/asset-1/image',
      download_url: '/api/social-media/assets/asset-1/image?download=1',
      script_id: '',
      correct_answer: 'fui',
      content: { language_variant: 'spanish_latam', category: 'game' },
      layout_report: {
        width: 1080,
        height: 1350,
        language_variant: 'spanish_latam',
        category: 'game',
        surface_color: '#082D83',
        used_placeholder: false,
        template_exists: true,
        text_region_px: [],
        content_height_px: 340,
        max_height_px: 452,
        utilization_pct: 75.2,
        font_sizes_px: [],
      },
      created_at: '2026-12-02T15:00:00Z',
      status: 'generated',
    });

    render(<SocialMediaView script={null} onError={onError} onSuccess={onSuccess} />);

    expect(await screen.findByText('19 / 20 templates ready')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Language Variant/i), {
      target: { value: 'spanish_latam' },
    });
    fireEvent.change(screen.getByLabelText(/Content Category/i), {
      target: { value: 'game' },
    });

    // Draft with Gemini populates GAME fields without auto-rendering
    fireEvent.click(screen.getByRole('button', { name: /Draft with Gemini/i }));
    await waitFor(() => {
      expect((screen.getByLabelText(/Challenge Heading/i) as HTMLInputElement).value).toBe(
        '¡ELIGE LA CORRECTA!'
      );
    });
    expect(api.renderSocialMediaImage).not.toHaveBeenCalled();

    // Update Preview displays 4:5 preview and utilization
    fireEvent.click(screen.getByRole('button', { name: /Update Preview/i }));
    expect(await screen.findByText(/Panel fill: 75.2%/i)).toBeInTheDocument();

    // Render & Save persists locally
    fireEvent.click(screen.getByRole('button', { name: /Render & Save PNG/i }));
    await waitFor(() => {
      expect(api.renderSocialMediaImage).toHaveBeenCalledWith(
        expect.objectContaining({
          language_variant: 'spanish_latam',
          category: 'game',
          correct_answer: 'fui',
          use_placeholder_if_missing: false,
        })
      );
    });
  });

  it('disables Render & Save when slot master template is missing', async () => {
    render(<SocialMediaView script={null} onError={onError} onSuccess={onSuccess} />);
    expect(await screen.findByText('19 / 20 templates ready')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Language Variant/i), {
      target: { value: 'italian' },
    });
    fireEvent.change(screen.getByLabelText(/Content Category/i), {
      target: { value: 'fun_fact' },
    });

    expect(screen.getByRole('button', { name: /Render & Save PNG/i })).toBeDisabled();
    expect(screen.getByLabelText(/Placeholder preview/i)).toBeInTheDocument();
  });
});
