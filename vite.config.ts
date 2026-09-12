import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
    base: './',
    plugins: [
        react(),
        VitePWA({
            registerType: 'autoUpdate',
            includeAssets: [
                'favicon-16.png',
                'favicon-32.png',
                'apple-touch-icon.png',
                'preview.png',
            ],
            manifest: {
                id: './',
                name: 'Grainrad ASCII Converter',
                short_name: 'Grainrad',
                description: 'Local-first ASCII, dithering, halftone, and retro effects editor',
                start_url: './',
                scope: './',
                display: 'standalone',
                background_color: '#0a0a0a',
                theme_color: '#0a0a0a',
                icons: [
                    {
                        src: 'icon-192.png',
                        sizes: '192x192',
                        type: 'image/png',
                        purpose: 'any',
                    },
                    {
                        src: 'icon-512.png',
                        sizes: '512x512',
                        type: 'image/png',
                        purpose: 'any',
                    },
                    {
                        src: 'icon-maskable-512.png',
                        sizes: '512x512',
                        type: 'image/png',
                        purpose: 'maskable',
                    },
                ],
            },
            workbox: {
                cleanupOutdatedCaches: true,
                globPatterns: ['**/*.{js,css,html,ico,png,svg,webmanifest,woff,woff2}'],
            },
        }),
    ],
    build: {
        chunkSizeWarningLimit: 850,
    },
});
