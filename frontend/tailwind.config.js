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

          softBg: 'var(--savor-soft-bg)',
          softBorder: 'var(--savor-soft-border)',
          softFg: 'var(--savor-soft-fg)',
          todayBg: 'var(--savor-today-bg)',
          todayBorder: 'var(--savor-today-border)',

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

          veg: 'var(--savor-veg)',
          vegBg: 'var(--savor-veg-bg)',
          nonveg: 'var(--savor-nonveg)',
          nonvegBg: 'var(--savor-nonveg-bg)',
          egg: 'var(--savor-egg)',
          eggBg: 'var(--savor-egg-bg)',
        },
      },
      borderRadius: {
        'savor-sm': 'var(--savor-radius-sm)',
        savor: 'var(--savor-radius-md)',
        'savor-lg': 'var(--savor-radius-lg)',
      },
      boxShadow: {
        'savor-sm': 'var(--savor-shadow-sm)',
        'savor-card': 'var(--savor-shadow-card)',
        'savor-card-hover': 'var(--savor-shadow-card-hover)',
        'savor-popover': 'var(--savor-shadow-popover)',
        'savor-modal': 'var(--savor-shadow-modal)',
      },
    },
  },
  plugins: [],
};
