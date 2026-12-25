import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { VitePWA } from 'vite-plugin-pwa'

// Las mismas cabeceras que public/_headers, para probar en local
const headers = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp'
}

export default defineConfig({
  server: { headers },
  preview: { headers },
  plugins: [
    vue(),
    VitePWA({
      registerType: 'autoUpdate',
      // Service worker propio: ademas de la cache offline, monta el aviso de la noche
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.js',
      injectManifest: {
        // Los .wasm de ONNX pesan mas de 20 MB: no van en la cache offline
        globIgnores: ['**/*.wasm'],
        // La letra tambien, para que sin conexion se vea igual
        globPatterns: ['**/*.{js,css,html,woff2}']
      },
      manifest: {
        name: 'TODAYOUTFIT',
        short_name: 'TODAYOUTFIT',
        description: 'Tu armario y que ponerte mañana segun el tiempo',
        lang: 'es',
        // Android pinta con el la barra de abajo del movil, y solo admite un color para los dos modos
        theme_color: '#000000',
        background_color: '#f2f2f7',
        display: 'standalone',
        // Compartir una foto desde otra app (Android con la app instalada)
        share_target: {
          action: '/compartir',
          method: 'POST',
          enctype: 'multipart/form-data',
          params: { files: [{ name: 'foto', accept: ['image/*'] }] }
        },
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      }
    })
  ]
})
