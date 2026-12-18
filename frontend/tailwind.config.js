/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          '"Plus Jakarta Sans"',
          'system-ui',
          '-apple-system',
          'BlinkMacSystemFont',
          '"Segoe UI"',
          'Roboto',
          'sans-serif',
        ],
      },
      colors: {
        savor: {
          bg: 'var(--savor-bg)',
          surface: 'var(--savor-surface)',
          card: 'var(--savor-surface)',
          subtle: 'var(--savor-subtle)',
          mutedBg: 'var(--savor-muted)',
          hover: 'var(--savor-hover)',
          ink: 'var(--savor-ink-surface)',

          fg: 'var(--savor-fg)',
          secondary: 'var(--savor-fg-secondary)',
          muted: 'var(--savor-fg-muted)',
          inverse: 'var(--savor-fg-inverse)',

          primary: 'var(--savor-primary)',
          primaryHover: 'var(--savor-primary-hover)',
          activeBg: 'var(--savor-primary-tint)',
          activeBgStrong: 'var(--savor-primary-tint-strong)',
          activeFg: 'var(--savor-primary-fg)',

          border: 'var(--savor-border)',
          borderStrong: 'var(--savor-border-strong)',
          input: 'var(--savor-input)',

          aiBg: 'var(--savor-ai-bg)',
          aiBorder: 'var(--savor-ai-border)',
          aiFg: 'var(--savor-ai-fg)',

          successBg: 'var(--savor-success-bg)',
          successBorder: 'var(--savor-success-border)',
          successFg: 'var(--savor-success-fg)',

          warningBg: 'var(--savor-warning-bg)',
          warningBorder: 'var(--savor-warning-border)',
          warningFg: 'var(--savor-warning-fg)',

          infoBg: 'var(--savor-info-bg)',
          infoBorder: 'var(--savor-info-border)',
          infoFg: 'var(--savor-info-fg)',

          errorBg: 'var(--savor-error-bg)',
          errorBorder: 'var(--savor-error-border)',
          errorFg: 'var(--savor-error-fg)',
          errorSolid: 'var(--savor-error-solid)',
          errorSolidHover: 'var(--savor-error-solid-hover)',

          avatarBg: 'var(--savor-avatar-bg)',
          avatarFg: 'var(--savor-avatar-fg)',
        },
      },
      borderRadius: {
        'savor-sm': 'var(--savor-radius-sm)',
        savor: 'var(--savor-radius-md)',
        'savor-lg': 'var(--savor-radius-lg)',
      },
      boxShadow: {
        'savor-card': '0 2px 10px rgba(38, 38, 34, 0.03)',
        'savor-popover': '0 10px 28px rgba(38, 38, 34, 0.10)',
        'savor-modal': '0 20px 44px rgba(38, 38, 34, 0.16)',
      },
    },
  },
  plugins: [],
};
