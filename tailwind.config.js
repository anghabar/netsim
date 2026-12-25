/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ["class"],
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    container: {
      center: true,
      padding: "2rem",
      screens: {
        "2xl": "1400px",
      },
    },
    extend: {
      // Grey text stays readable (at least 4.5 to 1) on the dark surfaces. Only text changes, not fills or borders.
      textColor: {
        zinc: { 500: '#9d9da7', 600: '#94949e', 700: '#8b8b95', 800: '#8b8b95' },
        'netsim-purple': '#a78bfa',
      },

      // ===== TYPOGRAPHY =====
      fontFamily: {
        sans: ['"Atkinson Hyperlegible"', '"Segoe UI"', 'system-ui', 'sans-serif'],
        mono: ['"DM Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'Consolas', 'monospace'],
        display: ['"Pixelify Sans"', 'Consolas', 'monospace'],
      },

      // ===== CORNERS: 4 px on buttons and fields, 6 px on dialogs; panels have none =====
      borderRadius: {
        DEFAULT: '4px',
        sm: '2px',
        md: '4px',
        lg: '6px',
        xl: '6px',
        '2xl': '6px',
        '3xl': '6px',
        '4xl': '6px',
        premium: '6px',
      },

      // ===== COLORS =====
      colors: {
        // Names by use. The values are in src/styles/variables.css.
        page: 'var(--bg)',
        panel: 'var(--panel)',
        raised: 'var(--raised)',
        fg: 'var(--text)',
        dim: 'var(--muted)',
        line: { DEFAULT: 'var(--line)', strong: 'var(--line-strong)' },
        hover: 'var(--hover)',
        select: 'var(--select)',
        'on-accent': 'var(--on-accent)',
        floor: 'var(--floor)',
        ok: 'var(--ok)',
        bad: 'var(--bad)',
        warn: 'var(--warn)',
        link: 'var(--link)',
        logo: 'var(--logo)',
        screen: { DEFAULT: 'var(--screen)', raised: 'var(--screen-raised)', fg: 'var(--screen-text)' },

        // The palette.
        ink: 'var(--ink)',
        plum: 'var(--plum)',
        mauve: 'var(--mauve)',
        brick: 'var(--brick)',
        straw: 'var(--straw)',
        cream: 'var(--cream)',
        pine: 'var(--pine)',
        orange: { DEFAULT: 'var(--orange)' },
        green: { DEFAULT: 'var(--green)' },
        blue: { DEFAULT: 'var(--blue)' },
        sky: { DEFAULT: 'var(--sky)', light: 'var(--sky-light)' },
        red: { DEFAULT: 'var(--red)', dark: 'var(--red-dark)' },

        // shadcn/ui names, mapped onto the same colours.
        border: 'var(--line)',
        input: 'var(--line-strong)',
        ring: 'var(--focus)',
        background: 'var(--bg)',
        foreground: 'var(--text)',
        primary: { DEFAULT: 'var(--accent)', foreground: 'var(--on-accent)' },
        secondary: { DEFAULT: 'var(--panel)', foreground: 'var(--text)' },
        destructive: { DEFAULT: 'var(--red)', foreground: 'var(--cream)' },
        muted: { DEFAULT: 'var(--panel)', foreground: 'var(--muted)' },
        popover: { DEFAULT: 'var(--panel)', foreground: 'var(--text)' },
        card: { DEFAULT: 'var(--panel)', foreground: 'var(--text)' },
        accent: {
          DEFAULT: 'var(--accent)',
          foreground: 'var(--on-accent)',
          400: 'var(--link)',
          500: 'var(--blue)',
        },

        // ===== NETSIM BRAND COLORS =====
        'netsim': {
          primary: 'var(--blue)',
          'primary-light': 'var(--sky)',
          'primary-dark': 'var(--blue-dark)',
          cyan: 'var(--sky)',
          'cyan-light': 'var(--sky-light)',
          purple: 'var(--mauve)',
          violet: 'var(--mauve)',
          pink: 'var(--brick)',
          indigo: 'var(--plum)',
        },

        // ===== BACKGROUND SCALE =====
        'bg': {
          deepest: '#030303',
          primary: '#050505',
          elevated: '#0a0a0b',
          surface: '#0f1115',
          card: '#141820',
          hover: 'rgba(255,255,255,0.03)',
          active: 'rgba(255,255,255,0.06)',
        },

        // ===== GLASS COLORS =====
        'glass': {
          bg: 'rgba(13, 17, 28, 0.7)',
          'bg-dark': 'rgba(8, 10, 18, 0.85)',
          'bg-light': 'rgba(20, 25, 40, 0.6)',
          border: 'rgba(255, 255, 255, 0.08)',
          'border-light': 'rgba(255, 255, 255, 0.12)',
          surface: 'rgba(255, 255, 255, 0.03)',
          highlight: 'rgba(255, 255, 255, 0.1)',
        },

        // ===== NEON COLORS =====
        'neon': {
          blue: '#29d9ff',
          purple: '#bd5fff',
          pink: '#ff4d94',
          green: '#00ff9d',
          orange: '#ff9100',
          cyan: '#06b6d4',
          violet: '#8b5cf6',
        },

        // ===== STATUS COLORS =====
        'status': {
          up: '#22c55e',
          down: '#ef4444',
          warning: '#f59e0b',
          info: '#3b82f6',
          success: '#10b981',
          error: '#dc2626',
        },

        // Legacy support
        'network-bg': '#030508',
        'panel-bg': 'rgba(13, 17, 28, 0.6)',
        'card-bg': 'rgba(20, 25, 40, 0.4)',
      },

      // ===== BOX SHADOWS: none but a small soft one for what floats =====
      boxShadow: {
        'neon-blue': '0 0 0 1px var(--accent)',
        'neon-purple': '0 0 0 1px var(--line-strong)',
        'neon-cyan': '0 0 0 1px var(--accent)',
        'neon-green': '0 0 0 1px var(--ok)',
        frame: '0 0 0 1px var(--line-strong)',
        lifted: '0 4px 16px color-mix(in srgb, var(--ink) 14%, transparent)',
      },

      // ===== KEYFRAMES =====
      // Most animations are defined in src/styles/animations.css. Only add here what is not there.
      keyframes: {
        // shadcn/ui accordion
        "accordion-down": {
          from: { height: "0" },
          to: { height: "var(--radix-accordion-content-height)" },
        },
        "accordion-up": {
          from: { height: "var(--radix-accordion-content-height)" },
          to: { height: "0" },
        },
        // Uses the scale property, so it does not replace a transform that positions the element.
        scaleIn: {
          from: { opacity: '0', scale: '0.95' },
          to: { opacity: '1', scale: '1' },
        },
      },

      // ===== ANIMATIONS =====
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
        'scale-in': 'scaleIn 0.2s ease-out',
        // Also in animations.css; listed here so that variants such as after: work.
        'shimmer': 'shimmer 2s infinite',
        'fade-in-left': 'revealLeft 0.3s ease-out',
        'fade-in-right': 'revealRight 0.3s ease-out',
        // Two soft bounces and then still.
        'bounce-slow': 'bounceSoft 2s ease-in-out 2',
      },

      // ===== BACKDROP BLUR =====
      backdropBlur: {
        xs: '2px',
        sm: '4px',
        md: '12px',
        lg: '20px',
        xl: '24px',
        '2xl': '40px',
        '3xl': '64px',
      },

      // ===== TRANSITION TIMING =====
      transitionTimingFunction: {
        'bounce': 'cubic-bezier(0.68, -0.55, 0.265, 1.55)',
        'smooth': 'cubic-bezier(0.4, 0, 0.2, 1)',
        'snap': 'cubic-bezier(0.16, 1, 0.3, 1)',
        'premium': 'cubic-bezier(0.16, 1, 0.3, 1)',
      },

      // ===== Z-INDEX =====
      zIndex: {
        '60': '60',
        '70': '70',
        '80': '80',
        '90': '90',
        '100': '100',
        'modal': '1000',
        'tooltip': '1100',
        'dropdown': '1200',
        'overlay': '1300',
        'max': '9999',
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
}
