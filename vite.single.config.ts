import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';

function inlineSingleFilePlugin(): Plugin {
  return {
    name: 'inline-single-file',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      let htmlKey: string | null = null;
      const jsChunks: string[] = [];
      const cssChunks: string[] = [];

      for (const [key, item] of Object.entries(bundle)) {
        if (key.endsWith('.html') && item.type === 'asset') {
          htmlKey = key;
        } else if (key.endsWith('.js') && item.type === 'chunk') {
          jsChunks.push(key);
        } else if (key.endsWith('.css') && item.type === 'asset') {
          cssChunks.push(key);
        }
      }

      if (!htmlKey) return;
      const htmlAsset = bundle[htmlKey];
      if (htmlAsset.type !== 'asset') return;
      let html = String(htmlAsset.source);

      // Remove PWA/manifest/icon external links that fail over file://
      html = html.replace(/<link[^>]+rel=["'](?:apple-touch-icon|icon)["'][^>]*>\s*/gi, '');

      // Inline CSS
      for (const cssKey of cssChunks) {
        const asset = bundle[cssKey];
        if (asset.type !== 'asset') continue;
        const css = String(asset.source);
        const re = new RegExp(`<link[^>]+href=["'][^"']*${cssKey.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}["'][^>]*>`, 'i');
        html = html.replace(re, () => `<style>${css}</style>`);
        delete bundle[cssKey];
      }

      // Inline JS (as classic script placed before </body> so #root already exists)
      const inlineScripts: string[] = [];
      for (const jsKey of jsChunks) {
        const chunk = bundle[jsKey];
        if (chunk.type !== 'chunk') continue;
        const safeCode = chunk.code.replace(/<\/script>/gi, '<\\/script>');
        const re = new RegExp(`<script[^>]+src=["'][^"']*${jsKey.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}["'][^>]*><\\/script>\\s*`, 'i');
        html = html.replace(re, '');
        inlineScripts.push(`<script>${safeCode}</script>`);
        delete bundle[jsKey];
      }
      if (inlineScripts.length > 0) {
        html = html.replace(/<\/body>/i, () => `${inlineScripts.join('\n')}\n</body>`);
      }

      html = html.replace(/<link[^>]+rel=["']modulepreload["'][^>]*>\s*/gi, '');

      htmlAsset.source = html;
      const outPath = path.resolve(process.cwd(), 'public', 'BloxParty.html');
      const txtPath = path.resolve(process.cwd(), 'public', 'bloxparty-single.txt');
      fs.mkdirSync(path.dirname(outPath), { recursive: true });
      fs.writeFileSync(outPath, html, 'utf8');
      fs.writeFileSync(txtPath, html, 'utf8');
    },
  };
}

function stubPwaPlugin(): Plugin {
  const virtualId = 'virtual:pwa-register';
  const resolvedId = '\0' + virtualId;
  return {
    name: 'stub-pwa-register',
    resolveId(id) {
      if (id === virtualId) return resolvedId;
      return null;
    },
    load(id) {
      if (id === resolvedId) return 'export function registerSW() { return () => {}; }';
      return null;
    },
  };
}

export default defineConfig({
  mode: 'production',
  base: './',
  define: {
    __BLOX_STANDALONE__: 'true',
    'process.env.NODE_ENV': '"production"',
  },
  plugins: [stubPwaPlugin(), react(), tailwindcss(), inlineSingleFilePlugin()],
  resolve: {
    dedupe: ['react', 'react-dom'],
    alias: {
      '@': path.resolve(import.meta.dirname, '.'),
    },
  },
  build: {
    outDir: 'dist-single',
    emptyOutDir: true,
    cssCodeSplit: false,
    assetsInlineLimit: 100000000,
    modulePreload: false,
    rolldownOptions: {
      output: {
        format: 'iife',
      },
    },
  },
});
