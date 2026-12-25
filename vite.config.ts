import { defineConfig, type ViteDevServer } from 'vite'
import { attachRooms } from './server/rooms'
function connect({ httpServer }: Pick<ViteDevServer, 'httpServer'>) {
  if (httpServer) attachRooms(httpServer as import('node:http').Server)
}

export default defineConfig({
  plugins: [{ name: 'blanket-rooms', configureServer: connect, configurePreviewServer: connect }],
  base: './',
  build: {
    target: 'es2022',
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('/three/examples/')) return 'geometry'
          if (id.includes('/node_modules/three/')) return 'three'
        },
      },
    },
  },
})
