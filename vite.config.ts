import { defineConfig } from 'vite'
export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    rolldownOptions: {
      input: ['index.html', 'method.html', 'platform.html', 'garden.html', 'credits.html', 'wind.html'],
      output: {
        codeSplitting: {
          groups: [
            { name: 'three-core', test: /\/three\/build\/three\.core\.js$/ },
            { name: 'three-webgl', test: /\/three\/build\/three\.module\.js$/ },
          ],
        },
      },
    },
  },
})
