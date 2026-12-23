// tools/build-help.mjs – bygger help.js (Hjälp under Inställningar) från docs/MANUAL.md och docs/MANUAL.en.md.
// Bara rubriker (##), stycken och punkter (-); **fet** blir vanlig text. Kör: node tools/build-help.mjs
import { readFileSync, writeFileSync } from 'node:fs';
const root = new URL('..', import.meta.url);
const parse = (f) => {
  const out = []; let sec = null;
  for (const raw of readFileSync(new URL(f, root), 'utf8').split('\n')) {
    const l = raw.trim().replace(/\*\*(.+?)\*\*/g, '$1');
    if (!l || l.startsWith('# ')) continue;
    if (l.startsWith('## ')) { sec = [l.slice(3), []]; out.push(sec); continue; }
    if (!sec) { sec = ['', []]; out.push(sec); }
    sec[1].push(l.startsWith('- ') ? ['li', l.slice(2)] : ['p', l]);
  }
  return out;
};
const HELP = { sv: parse('docs/MANUAL.md'), en: parse('docs/MANUAL.en.md') };
writeFileSync(new URL('help.js', root), '// help.js – byggs av tools/build-help.mjs från docs/MANUAL.md och docs/MANUAL.en.md. Ändra inte här.\nexport const HELP = ' + JSON.stringify(HELP, null, 0).replace(/\],\[/g, '],\n[') + ';\n');
console.log('help.js:', HELP.sv.length, 'avsnitt (sv),', HELP.en.length, '(en)');
