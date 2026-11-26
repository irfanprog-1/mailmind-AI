/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        display: ['Plus Jakarta Sans', 'Inter', 'system-ui', 'sans-serif'],
        serif: ['Instrument Serif', 'Georgia', 'serif'],
        mono: ['JetBrains Mono', 'monospace'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(28, 25, 23, 0.04), 0 4px 16px -4px rgba(28, 25, 23, 0.06)',
        elevated: '0 12px 36px -8px rgba(28, 25, 23, 0.12), 0 2px 6px rgba(28, 25, 23, 0.04)',
        accent: '0 6px 20px -4px rgba(37, 78, 219, 0.28)',
      },
    },
  },
  plugins: [],
};
