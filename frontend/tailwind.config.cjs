const palette = [
  'dark', 'surface', 'card', 'input', 'border', 'text', 'muted', 'accent',
  'on-accent', 'scheduled', 'ready', 'warning', 'missing', 'error', 'error-ink', 'rose', 'rose-ink',
];

module.exports = {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      opacity: {
        15: '0.15',
        35: '0.35',
        45: '0.45',
        65: '0.65',
        85: '0.85',
      },
      spacing: { 4.5: '1.125rem' },
      colors: {
        brand: Object.fromEntries(
          palette.map((name) => [name, `rgb(var(--palette-${name}) / <alpha-value>)`]),
        ),
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
    },
  },
};
