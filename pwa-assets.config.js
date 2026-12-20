// Generates the PWA icons in public/ from public/icon.svg:  npx @vite-pwa/assets-generator
// (Only needed again if the logo changes; the generated PNGs are committed.)
import { defineConfig } from '@vite-pwa/assets-generator/config';

const brand = '#0a4a50';
export default defineConfig({
  headLinkOptions: { preset: '2023' },
  preset: {
    transparent: { sizes: [64, 192, 512], favicons: [[48, 'favicon.ico']], padding: 0 },
    // Android cuts maskable icons into circles/squircles: keep the logo inside the safe zone.
    maskable: { sizes: [512], padding: 0.25, resizeOptions: { background: brand } },
    apple: { sizes: [180], padding: 0.15, resizeOptions: { background: brand } },
  },
  images: ['public/icon.svg'],
});
