import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import path from 'path'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.ico', 'icons/*.png'],
      manifest: {
        name: 'LocalBench',
        short_name: 'LocalBench',
        description: 'Local-first experiment runner for HuggingFace models',
        theme_color: '#000000',
        background_color: '#000000',
        display: 'standalone',
        icons: [
          {
            src: 'icons/icon-192.png',
            sizes: '192x192',
            type: 'image/png'
          },
          {
            src: 'icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png'
          }
        ]
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
        // Increase limit for large ML model files (WebLLM, Transformers.js)
        maximumFileSizeToCacheInBytes: 50 * 1024 * 1024 // 50 MB
      }
    })
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src')
    }
  },
  build: {
    // Increase chunk size warning limit for ML libraries
    chunkSizeWarningLimit: 6000,
    rollupOptions: {
      output: {
        // Split ML libraries into separate chunks for better caching
        manualChunks: {
          'transformers': ['@huggingface/transformers'],
          'webllm': ['@mlc-ai/web-llm']
        }
      }
    }
  },
  // Required for WebLLM WASM support
  optimizeDeps: {
    exclude: ['@mlc-ai/web-llm']
  }
})
