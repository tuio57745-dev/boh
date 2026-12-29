import fs from 'node:fs';
import path from 'node:path';
import { transformSync } from 'esbuild';

const rootDir = process.cwd();
const distDir = path.join(rootDir, 'dist');
const htmlPath = path.join(distDir, 'index.html');
const outPath = path.join(rootDir, 'public', 'MiniCraft.html');

if (!fs.existsSync(htmlPath)) {
  throw new Error('dist/index.html non trovato. Esegui prima `npm run build`.');
}

let html = fs.readFileSync(htmlPath, 'utf8');

// Remove external font & manifest links so the file works 100% offline
html = html.replace(/<link[^>]*fonts\.googleapis\.com[^>]*>\s*/gi, '');
html = html.replace(/<link[^>]*fonts\.gstatic\.com[^>]*>\s*/gi, '');
html = html.replace(/<link[^>]*rel=["']manifest["'][^>]*>\s*/gi, '');
html = html.replace(/<link[^>]*apple-touch-icon[^>]*>\s*/gi, '');
html = html.replace(/<link[^>]*rel=["']icon["'][^>]*>\s*/gi, '');

// Inline stylesheet(s)
html = html.replace(/<link[^>]+rel=["']stylesheet["'][^>]+href=["']([^"']+)["'][^>]*>/gi, (_m, href) => {
  const rel = href.replace(/^\//, '');
  const cssPath = path.join(distDir, rel);
  if (!fs.existsSync(cssPath)) return '';
  const css = fs.readFileSync(cssPath, 'utf8').replace(/<\/style/gi, '<\\/style');
  return `<style>${css}</style>`;
});

// Inline module script(s) as classic IIFE scripts so file:// works on every browser
let scriptTag = '';
html = html.replace(/<script[^>]+src=["']([^"']+)["'][^>]*><\/script>\s*/gi, (_m, src) => {
  if (/registerSW/i.test(src)) return '';
  const rel = src.replace(/^\//, '');
  const jsPath = path.join(distDir, rel);
  if (!fs.existsSync(jsPath)) return '';
  const rawJs = fs.readFileSync(jsPath, 'utf8');
  const transformed = transformSync(rawJs, {
    loader: 'js',
    format: 'iife',
    target: 'es2020',
    minify: true,
  });
  const safeJs = transformed.code.replace(/<\/script/gi, '<\\/script');
  scriptTag += `<script>${safeJs}</script>\n`;
  return '';
});

// IMPORTANT: use replacer function so "$&", "$'", "$`" inside minified JS are never expanded!
if (scriptTag) {
  const bodyIdx = html.lastIndexOf('</body>');
  if (bodyIdx >= 0) {
    html = html.slice(0, bodyIdx) + scriptTag + html.slice(bodyIdx);
  } else {
    html += scriptTag;
  }
}

const outTxtPath = path.join(rootDir, 'public', 'minicraft-single.txt');
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, html, 'utf8');
fs.writeFileSync(outTxtPath, html, 'utf8');

const sizeKb = (Buffer.byteLength(html, 'utf8') / 1024).toFixed(1);
console.log(`Creato ${outPath} e ${outTxtPath} (${sizeKb} KB)`);
