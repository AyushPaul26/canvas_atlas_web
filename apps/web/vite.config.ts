import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const file = (relativePath: string) => fileURLToPath(new URL(relativePath, import.meta.url));

export default defineConfig(({ mode }) => ({
  define: { __CONNECTED__: JSON.stringify(mode === 'connected') },
  root: file('.'),
  appType: 'mpa',
  build: {
    outDir: 'out',
    rolldownOptions: {
      input: {
        landing: file('index.html'),
        teach: file('teach/index.html'),
        orbitLesson: file('learn/orbits/index.html'),
      },
    },
  },
}));
