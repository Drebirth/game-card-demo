import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
    plugins: [react()],
    base: '/app/',
    build: {
        outDir: '../public/app',
        emptyOutDir: true
    },
    server: {
        port: 5174,
        proxy: {
            '/api': 'http://localhost:3000',
            '/img': 'http://localhost:3000',
            '/css': 'http://localhost:3000',
            '/js': 'http://localhost:3000',
            '/audio': 'http://localhost:3000',
            '/icons': 'http://localhost:3000',
            '/manifest.webmanifest': 'http://localhost:3000',
            '/sw.js': 'http://localhost:3000',
            '/offline.html': 'http://localhost:3000',
            '/ws': {
                target: 'ws://localhost:3000',
                ws: true
            }
        }
    }
});
