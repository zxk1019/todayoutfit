import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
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
        globIgnores: ['**/*.wasm']
      },
      manifest: {
        name: 'TODAYOUTFIT',
        short_name: 'TODAYOUTFIT',
        description: 'Tu armario y que ponerte mañana segun el tiempo',
        lang: 'es',
        theme_color: '#f2f2f7',
        background_color: '#f2f2f7',
        display: 'standalone',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      }
    })
  ]
})
