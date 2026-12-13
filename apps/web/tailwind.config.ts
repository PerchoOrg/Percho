import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './lib/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // The site's look (phase1033, owner 2026-12-13: 「喜欢这个新的风格 和
        // landing一致 全站都改成这个」): white, one green, `(site)/site.css`'s
        // ink and lines. Was the cream "Aman" palette; the admin console and
        // `watch/` were the last pages on it.
        bg: '#fafaf8',
        surface: '#ffffff',
        ink: '#111111',
        ink2: '#5b5b5b',
        muted: '#8a8a86',
        line: '#e2e2de',
        'line-strong': '#c9c9c4',
        green: '#0e4534',

        // The palette above is the whole palette. The dark-theme aliases this
        // file used to carry (cream / gold / bronze / ink3 / accent) all
        // resolved to one of the six tokens above after the light-theme
        // switch, so `text-gold` rendered ink — retired in phase51, the call
        // sites now name the token they actually get.
      },
      fontFamily: {
        sans: [
          '-apple-system',
          'BlinkMacSystemFont',
          '"SF Pro Text"',
          'var(--font-inter)',
          'system-ui',
          'sans-serif',
        ],
        serif: ['var(--font-serif-display)', 'Source Serif 4', 'Georgia', 'serif'],
      },
      letterSpacing: {
        tighter: '-0.02em',
        eyebrow: '0.22em',
      },
    },
  },
  plugins: [],
};

export default config;
