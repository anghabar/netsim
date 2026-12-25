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
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'Fira Code', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'Consolas', 'monospace'],
        display: ['Inter', 'sans-serif'],
      },

      // ===== BORDER RADIUS =====
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
        'premium': '18px',
        'xl': '1rem',
        '2xl': '1.25rem',
        '3xl': '1.5rem',
        '4xl': '2rem',
      },

      // ===== COLORS =====
      colors: {
        // shadcn/ui base
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
          50: '#f0f9ff',
          100: '#e0f2fe',
          200: '#bae6fd',
          300: '#7dd3fc',
          400: '#38bdf8',
          500: '#0ea5e9',
          600: '#0284c7',
          700: '#0369a1',
          800: '#075985',
          900: '#0c4a6e',
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },

        // ===== NETSIM BRAND COLORS =====
        'netsim': {
          primary: '#29d9ff',
          'primary-light': '#7ae7ff',
          'primary-dark': '#00b8e6',
          cyan: '#29d9ff',
          'cyan-light': '#7ae7ff',
          purple: '#8b5cf6',
          violet: '#a855f7',
          pink: '#ec4899',
          indigo: '#6366f1',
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

      // ===== BACKGROUND IMAGES =====
      backgroundImage: {
        // Mesh Gradients
        'mesh-gradient': 'linear-gradient(-45deg, #030303, #0d1f3c, #1a0a2e, #030303)',
        'mesh-gradient-subtle': 'radial-gradient(circle at 50% -20%, rgba(120, 119, 198, 0.1), transparent)',
        'mesh-gradient-hero': 'linear-gradient(-45deg, #030303 0%, #0d1f3c 25%, #1a0a2e 50%, #0d1f3c 75%, #030303 100%)',

        // Glass Gradients
        'glass-gradient': 'linear-gradient(180deg, rgba(255, 255, 255, 0.05) 0%, rgba(255, 255, 255, 0.00) 100%)',
        'glass-shine': 'linear-gradient(135deg, rgba(255,255,255,0.1) 0%, transparent 50%, transparent 100%)',

        // Button Gradients
        'gradient-primary': 'linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%)',
        'gradient-secondary': 'linear-gradient(135deg, #8b5cf6 0%, #ec4899 100%)',
        'gradient-cyan': 'linear-gradient(135deg, #06b6d4 0%, #29d9ff 100%)',
        'gradient-success': 'linear-gradient(135deg, #10b981 0%, #22c55e 100%)',
        'gradient-danger': 'linear-gradient(135deg, #dc2626 0%, #ef4444 100%)',

        // Premium Effects
        'radial-glow-cyan': 'radial-gradient(circle at center, rgba(41, 217, 255, 0.15), transparent 70%)',
        'radial-glow-purple': 'radial-gradient(circle at center, rgba(139, 92, 246, 0.15), transparent 70%)',
        'radial-glow-pink': 'radial-gradient(circle at center, rgba(236, 72, 153, 0.15), transparent 70%)',

        // Particle Field
        'particles': 'radial-gradient(circle, rgba(41,217,255,0.15) 1px, transparent 1px)',
        'particles-subtle': 'radial-gradient(circle, rgba(255,255,255,0.05) 1px, transparent 1px)',

        // Noise Texture
        'noise': "url(\"data:image/svg+xml,%3Csvg viewBox='0 0 256 256' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noise'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.65' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noise)'/%3E%3C/svg%3E\")",
      },

      // ===== BOX SHADOWS =====
      boxShadow: {
        // Neon Glows
        'neon-blue': '0 0 12px rgba(41, 217, 255, 0.18)',
        'neon-blue-lg': '0 0 18px rgba(41, 217, 255, 0.22)',
        'neon-purple': '0 0 12px rgba(139, 92, 246, 0.18)',
        'neon-purple-lg': '0 0 18px rgba(139, 92, 246, 0.22)',
        'neon-pink': '0 0 12px rgba(236, 72, 153, 0.18)',
        'neon-cyan': '0 0 12px rgba(6, 182, 212, 0.18)',
        'neon-green': '0 0 12px rgba(34, 197, 94, 0.18)',

        // Glass Shadows
        'glass': '0 8px 32px rgba(0, 0, 0, 0.4), inset 0 1px 0 rgba(255, 255, 255, 0.05)',
        'glass-lg': '0 12px 48px rgba(0, 0, 0, 0.5), inset 0 1px 0 rgba(255, 255, 255, 0.08)',
        'glass-sm': '0 4px 16px rgba(0, 0, 0, 0.3), inset 0 1px 0 rgba(255, 255, 255, 0.03)',

        // Elevation
        'elevation-1': '0 2px 4px rgba(0, 0, 0, 0.3)',
        'elevation-2': '0 4px 8px rgba(0, 0, 0, 0.3)',
        'elevation-3': '0 8px 16px rgba(0, 0, 0, 0.4)',
        'elevation-4': '0 16px 32px rgba(0, 0, 0, 0.5)',
        'elevation-5': '0 24px 48px rgba(0, 0, 0, 0.6)',

        // Inner shadows
        'inner-glow': 'inset 0 0 20px rgba(99, 102, 241, 0.1)',
        'inner-highlight': 'inset 0 1px 0 rgba(255, 255, 255, 0.1)',

        // Button shadows
        'btn-primary': '0 4px 14px rgba(99, 102, 241, 0.4)',
        'btn-primary-hover': '0 6px 20px rgba(99, 102, 241, 0.5)',
        'btn-glow': '0 0 20px rgba(99, 102, 241, 0.4), 0 0 40px rgba(99, 102, 241, 0.2)',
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
