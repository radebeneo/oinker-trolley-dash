import { defineConfig } from 'vite';

// Dual entry points:
//  - index.html        -> the Trolley Dash game, booted inside the <iframe> (dash.oinker.co.za)
//  - host-preview.html -> mock oinker.co.za Order Confirmation host page
export default defineConfig({
  server: {
    port: 5173,
  },
  build: {
    target: 'es2020',
    rollupOptions: {
      input: {
        main: 'index.html',
        host: 'host-preview.html',
      },
    },
  },
});
