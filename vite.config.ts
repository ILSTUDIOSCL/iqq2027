import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * El código vive en `codigo/`. La raíz del repositorio queda para el juego YA COMPILADO
 * (index.html + assets/), que es lo que GitHub Pages sabe mostrar.
 *
 * base './' = rutas relativas: funciona en https://usuario.github.io/cualquier-repo/, en un dominio propio,
 * en Vercel y en local, sin escribir el nombre del repositorio en ninguna parte.
 */
export default defineConfig(({ mode }) => ({
  root: 'codigo',
  base: './',
  publicDir: false,
  plugins: [react()],
  assetsInclude: ['**/*.glb'],
  build: {
    outDir: mode === 'enlace' ? '../dist-enlace' : '../dist',
    emptyOutDir: true,
    target: 'es2022',
    // `npm run build:enlace` mete los modelos dentro del JavaScript, para sitios que no sirven archivos .glb
    assetsInlineLimit: mode === 'enlace' ? 8_000_000 : 0,
    chunkSizeWarningLimit: 4000,
  },
}));
