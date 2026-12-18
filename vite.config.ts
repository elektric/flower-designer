import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './',
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: false,
  },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'three',
              test: /[/\\]node_modules[/\\]three[/\\]/,
              maxSize: 450000,
            },
            {
              name: 'react',
              test: /[/\\]node_modules[/\\](react|react-dom|scheduler)[/\\]/,
            },
          ],
        },
      },
    },
  },
});
