import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.resolve(__dirname, '../public');

const JS_ORDER = [
  'js/icons.js',
  'js/data.js',
  'js/engine.js',
  'js/store.js',
  'js/views/overview.js',
  'js/views/leadSorter.js',
  'js/views/contacts.js',
  'js/views/inbox.js',
  'js/views/pipeline.js',
  'js/views/calendar.js',
  'js/views/clients.js',
  'js/views/finance.js',
  'js/views/analytics.js',
  'js/views/settings.js',
  'js/app.js',
];

function stripModuleSyntax(src) {
  return src
    .replace(/^import[\s\S]*?from\s+['"][^'"]+['"];?\s*$/gm, '')
    .replace(/^export\s+(default\s+)?/gm, '');
}

const css = await fs.readFile(path.join(PUBLIC, 'styles.css'), 'utf-8');
const jsChunks = [];
for (const rel of JS_ORDER) {
  const raw = await fs.readFile(path.join(PUBLIC, rel), 'utf-8');
  jsChunks.push(`// ===== ${rel} =====\n` + stripModuleSyntax(raw));
}

// Escape </script> inside inline JS just in case
const combinedJs = jsChunks.join('\n\n').replaceAll('</script>', '<\\/script>');

const html = `<!DOCTYPE html>
<html lang="en" data-theme="dark">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Greenway Solutions BOS — Bringing Ideas to Life</title>
  <style>
${css}
  </style>
</head>
<body>
  <div id="app"></div>
  <div id="modal-root"></div>
  <div id="toast-root" aria-live="polite"></div>
  <script>
(() => {
  // Sync with host theme if present
  window.addEventListener('themechange', () => {
    const isLight = document.documentElement.classList.contains('light');
    document.documentElement.setAttribute('data-theme', isLight ? 'light' : 'dark');
  });
${combinedJs}
})();
  </script>
</body>
</html>
`;

const outPath = path.resolve(__dirname, '../dist/greenway-bos-standalone.html');
await fs.mkdir(path.dirname(outPath), { recursive: true });
await fs.writeFile(outPath, html, 'utf-8');
console.log(`Built standalone BOS preview (${Math.round(html.length / 1024)} KB) at ${outPath}`);
