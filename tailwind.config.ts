import type { Config } from 'tailwindcss'

export default {
  content: ['./index.html', './src/**/*.{vue,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        archival: {
          ivory: '#f4f3ef',
          'ivory-warm': '#f5f4ef',
          plate: '#ecebe4',
          ink: '#14161c',
          slate: '#525663',
          klein: '#1938e6',
          'klein-deep': '#1428eb',
          gold: '#f1cd32',
          void: '#090a0f',
          white: '#ffffff',
        },
      },
      fontFamily: {
        serif: ['"Newsreader Variable"', '"Noto Serif SC"', '"Songti SC"', 'Georgia', 'serif'],
        sans: ['"Helvetica Neue"', '"IBM Plex Sans"', '"PingFang SC"', '-apple-system', 'BlinkMacSystemFont', 'Arial', 'sans-serif'],
      },
      borderRadius: {
        none: '0px',
      },
    },
  },
} satisfies Config
