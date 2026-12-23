// Node version of tools/build-single.ps1 (2026-11-15): builds one self-contained HTML file of the app.
// Same rules as the PowerShell script: inlines stylesheets, scripts (ES modules bundled), icons and local images,
// drops the manifest, loosens the CSP only in the generated file. The PWA in the project root is never modified.
// Same file in every project (keep the copies identical).
//   node tools/build-single.mjs            -> dist/<project>.html
//   node tools/build-single.mjs --out X    -> X (e.g. the downloadable copy next to the app)
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname, resolve, relative, basename, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { minJs, minCss } from './minify.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
// D62 (2026-12-16): kommentarer och indrag tas bort (tools/minify.mjs). Varje skript kompileras efteråt; går det inte används originalet.
// --no-min bygger utan minifiering (för felsökning).
const MIN = !process.argv.includes('--no-min');
const cssOut = (s) => (MIN ? minCss(s) : s);
function jsOut(code, file) {
  if (!MIN) return code;
  try { const m = minJs(code); new vm.Script(m, { filename: file }); return m; } catch (e) { console.warn(`Varning: ${file} minifieras inte (${e.message})`); return code; }
}
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8');
const attr = (tag, name) => { const m = new RegExp(`\\b${name}\\s*=\\s*["']([^"']*)["']`, 'i').exec(tag); return m ? m[1] : null; };
const isLocal = (u) => !!u && !/^([a-z]+:|\/\/)/i.test(u);
const clean = (u) => u.split(/[?#]/)[0].replace(/^\.\//, '');
const protect = (code, tag) => code.replace(new RegExp(`</(${tag})`, 'gi'), '<\\/$1');
const MIME = { '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.jpg': 'image/jpeg', '.webp': 'image/webp' };
function dataUri(rel) {
  const p = clean(rel), mime = MIME[extname(p).toLowerCase()];
  if (!mime) throw new Error('Unknown image type: ' + rel);
  return `data:${mime};base64,` + readFileSync(join(ROOT, p)).toString('base64');
}

// ---------- ES module bundling ----------
const importRe = /^[ \t]*import\s+(?:(\{[^}]*\})|\*\s+as\s+([\w$]+))\s+from\s+['"]([^'"]+)['"][ \t]*;?/gms;
const sideRe = /^[ \t]*import\s+['"]([^'"]+)['"][ \t]*;?/gm;
let modules, moduleOut;
function resolveSpec(fromRel, spec) {
  if (!/^\.{1,2}\//.test(spec)) throw new Error(`Only relative imports are supported: '${spec}' in ${fromRel}`);
  return relative(ROOT, resolve(dirname(join(ROOT, fromRel)), spec)).replace(/\\/g, '/');
}
function convertImports(rel, code) {
  code = code.replace(importRe, (_, names, star, spec) => {
    const dep = addModule(resolveSpec(rel, spec));
    return names ? `const ${names.replace(/([\w$]+)\s+as\s+([\w$]+)/g, '$1: $2')} = ${dep};` : `const ${star} = ${dep};`;
  });
  return code.replace(sideRe, (_, spec) => { addModule(resolveSpec(rel, spec)); return ''; });
}
function addModule(rel) {
  if (modules.has(rel)) return modules.get(rel);
  const name = '__mod_' + rel.replace(/[^A-Za-z0-9]/g, '_');
  modules.set(rel, name);
  let code = convertImports(rel, read(rel));
  if (/^\s*export\s+default\b/m.test(code)) throw new Error(`export default is not supported (${rel})`);
  const exps = [];
  for (const m of code.matchAll(/^export\s+(?:async\s+)?(?:function\*?|class|const|let|var)\s+([\w$]+)/gm)) exps.push(m[1]);
  // export const A = 1, B = 2: också namnen efter komma på samma rad (utanför parenteser/strängar).
  for (const m of code.matchAll(/^export\s+(?:const|let|var)\s+[\w$]+\s*=(.*)$/gm)) {
    let depth = 0, q = null, seg = '';
    for (const ch of m[1]) {
      if (q) { if (ch === q) q = null; continue; }
      if (ch === "'" || ch === '"' || ch === '`') q = ch;
      else if ('([{'.includes(ch)) depth++;
      else if (')]}'.includes(ch)) depth--;
      else if (ch === ',' && depth === 0) { seg = ''; continue; }
      seg += ch;
      const n = depth === 0 && seg.match(/^\s*([\w$]+)\s*=$/);
      if (n && !seg.endsWith('==')) exps.push(n[1]);
    }
  }
  for (const m of code.matchAll(/^export\s*\{([^}]*)\}/gm)) for (const part of m[1].split(',')) {
    const p = part.trim(); if (!p) continue;
    const a = /^([\w$]+)\s+as\s+([\w$]+)$/.exec(p); exps.push(a ? `${a[2]}: ${a[1]}` : p);
  }
  code = code.replace(/^export\s*\{[^}]*\}\s*;?/gm, '').replace(/^export\s+/gm, '');
  moduleOut.push(`// ---- ${rel} ----\nconst ${name} = (() => {\n'use strict';\n${code}\nreturn { ${exps.join(', ')} };\n})();`);
  return name;
}
const bundled = new Set();   // alla moduler som paketerats (kontroll mot modulepreload, 2026-12-16)
function bundleEntry(rel) {
  modules = new Map([[rel, '__entry']]); moduleOut = [];
  const code = convertImports(rel, read(rel));
  for (const k of modules.keys()) bundled.add(k);
  return [...moduleOut, `// ---- ${rel} ----\n(() => {\n'use strict';\n${code}\n})();`].join('\n\n');
}

// ---------- CSP ----------
function patchCsp(csp) {
  const d = new Map();
  for (const part of csp.split(';')) { const t = part.trim(); if (!t) continue; const [n, ...v] = t.split(/\s+/); d.set(n.toLowerCase(), v.join(' ').trim()); }
  const def = d.get('default-src') || '';
  for (const [k, add] of [['script-src', "'unsafe-inline'"], ['style-src', "'unsafe-inline'"], ['img-src', 'data:']]) {
    let v = d.has(k) ? d.get(k) : def;
    if (v === "'none'") v = '';
    if (!v.includes(add)) v = `${v} ${add}`.trim();
    d.set(k, v);
  }
  d.delete('manifest-src'); d.delete('worker-src');
  return [...d].map(([k, v]) => `${k} ${v}`.trim()).join('; ');
}

// ---------- Build ----------
const project = basename(ROOT);
let version = '?';
try { const m = /APP_VERSION\s*=\s*['"]([^'"]+)/.exec(read('version.js')); if (m) version = m[1]; } catch { /* no version.js */ }
let html = read('index.html');
const preloads = new Set();
html = html.replace(/(<meta\s+http-equiv=["']Content-Security-Policy["']\s+content=")([^"]*)(")/i, (_, a, c, b) => a + patchCsp(c) + b);
html = html.replace(/[ \t]*<link\b[^>]*>\r?\n?/gi, (tag) => {
  const rel = (attr(tag, 'rel') || '').toLowerCase(), href = attr(tag, 'href'), indent = /^[ \t]*/.exec(tag)[0];
  if (rel === 'manifest') return '';
  if (rel === 'modulepreload') { preloads.add(clean(href)); return ''; }   // 2026-12-16: allt ligger i filen, inget att förladda
  if (!isLocal(href)) return tag;
  if (rel === 'stylesheet') return `${indent}<style>\n${protect(cssOut(read(clean(href))), 'style')}\n${indent}</style>\n`;
  if (/\bicon\b/.test(rel)) return tag.replace(href, dataUri(href));
  return tag;
});
html = html.replace(/<img\b[^>]*>/gi, (tag) => { const src = attr(tag, 'src'); return isLocal(src) ? tag.replace(src, dataUri(src)) : tag; });
// 2026-12-16: index.html har skripten i <head> med defer och blocking="render" (sidan målas först när de körts). Inbakade
// skript körs direkt, så de flyttas sist i <body> (i samma ordning) – där de låg förut.
const moved = [];
html = html.replace(/[ \t]*<script\b([^>]*)>\s*<\/script>\r?\n?/gis, (tag) => {
  const src = attr(tag, 'src');
  if (!isLocal(src)) return tag;
  if (/\bdefer\b|type\s*=\s*["']module/i.test(tag) && html.indexOf(tag) < html.search(/<body\b/i)) { moved.push(inline(tag, src)); return ''; }
  return inline(tag, src) + '\n';
});
if (moved.length) html = html.replace(/<\/body>/i, () => moved.join('\n') + '\n</body>');   // funktion: $ i koden tolkas annars som mönster
function inline(tag, src) {
  const file = clean(src);
  const code = attr(tag, 'type') === 'module' ? bundleEntry(file) : read(file);
  const data = (tag.match(/\sdata-[\w-]+\s*=\s*["'][^"']*["']/gi) || []).join('');   // t.ex. data-prefix (install.js, boot-guard.js)
  return `<script${data}>\n// ---- ${file} ----\n${protect(jsOut(code, file), 'script')}\n</script>`;
}
html = html.replace(/^(<!doctype html>)/i, `$1\n<!-- ${project} v${version} as one file. Generated by tools/build-single.mjs - do not edit; change the source files and rebuild. -->`);

const oi = process.argv.indexOf('--out');
const out = oi > 0 ? resolve(process.argv[oi + 1]) : join(ROOT, 'dist', project + '.html');
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, html, 'utf8');
// index.html förladdar modulerna (modulepreload) så att de hämtas samtidigt: varna om någon saknas i listan.
if (preloads.size) {
  const miss = [...bundled].filter((m) => !preloads.has(m)), extra = [...preloads].filter((m) => !bundled.has(m));
  if (miss.length) console.warn('Varning: lägg till <link rel="modulepreload"> i index.html för: ' + miss.join(', '));
  if (extra.length) console.warn('Varning: modulepreload för fil som inte importeras: ' + extra.join(', '));
}
console.log(`Built ${out} (${Math.round(Buffer.byteLength(html) / 1024)} KB, v${version})`);
