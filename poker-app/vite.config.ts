import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: './',
  // Im Entwicklungsmodus (npm run dev) den Online-Server auf Port 8080 mitbenutzen.
  server: { proxy: { '/ws': { target: 'ws://localhost:8080', ws: true } } },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
});
