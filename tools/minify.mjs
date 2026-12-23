// minify.mjs (D62, 2026-12-16) – säker, enkel minifiering för build-single.mjs: bara kommentarer och indrag tas bort.
// Radbrytningar behålls (automatisk semikoloninsättning ändras inte). Strängar, mallsträngar och reguljära uttryck rörs inte.
// build-single kompilerar resultatet och använder originalet om det inte går (skydd mot feltolkning).
const RE_BEFORE = new Set([...'(,=:[!&|?{};+-*%<>~^']);
const RE_WORDS = /(?:^|[^\w$])(return|typeof|instanceof|in|of|new|delete|void|throw|case|do|else|yield|await)$/;
export function minJs(src) {
  let out = '', i = 0, n = src.length, lineStart = true, last = '', divOnLine = false;   // divOnLine: '/' tolkat som division på raden   // last = senaste tecken i kod (inte blanksteg)
  const tpl = [];   // stack: djup av { inne i ${ } för varje öppen mallsträng
  const push = (s) => { out += s; for (let k = s.length - 1; k >= 0; k--) { const ch = s[k]; if (!/\s/.test(ch)) { last = ch; break; } } };
  while (i < n) {
    const c = src[i], d = src[i + 1];
    if (c === '\n') { divOnLine = false; out = out.replace(/[ \t]+$/, ''); if (!out.endsWith('\n') && out.length) out += '\n'; lineStart = true; i++; continue; }
    if (lineStart && (c === ' ' || c === '\t' || c === '\r')) { i++; continue; }
    lineStart = false;
    // Säkerhet (granskning 2026-12-16): kommentar efter ett '/' som tolkats som division efter ')' kan vara en del av ett
    // reguljärt uttryck (if (x) /re/). Resten av raden behålls då exakt som den är (ett reguljärt uttryck går aldrig över flera rader).
    if (c === '/' && (d === '/' || d === '*') && divOnLine) { const e = src.indexOf('\n', i); const j = e < 0 ? n : e; push(src.slice(i, j)); i = j; continue; }
    if (c === '/' && d === '/') { while (i < n && src[i] !== '\n') i++; continue; }
    if (c === '/' && d === '*') { const e = src.indexOf('*/', i + 2); i = e < 0 ? n : e + 2; out += ' '; continue; }
    if (c === '"' || c === "'") { let j = i + 1; while (j < n && src[j] !== c) { if (src[j] === '\\') j++; if (src[j] === '\n') break; j++; } push(src.slice(i, j + 1)); i = j + 1; continue; }
    if (c === '`' || (c === '}' && tpl.length && tpl[tpl.length - 1] === 0)) {   // mallsträng: början, eller fortsättning efter ${ }
      if (c === '}') tpl.pop();
      let j = i + 1;
      while (j < n) { if (src[j] === '\\') { j += 2; continue; } if (src[j] === '`') break; if (src[j] === '$' && src[j + 1] === '{') { j++; tpl.push(0); break; } j++; }
      if (src[j] === '`' || j >= n) { push(src.slice(i, j + 1)); i = j + 1; } else { push(src.slice(i, j + 1)); i = j + 1; }
      continue;
    }
    if (c === '{' && tpl.length) tpl[tpl.length - 1]++;
    if (c === '}' && tpl.length) tpl[tpl.length - 1]--;
    if (c === '/') {
      const prevWord = out.slice(-12);
      if (!last || RE_BEFORE.has(last) || RE_WORDS.test(prevWord.trimEnd())) {   // reguljärt uttryck
        let j = i + 1, cls = false;
        while (j < n && src[j] !== '\n') { const ch = src[j]; if (ch === '\\') { j += 2; continue; } if (ch === '[') cls = true; else if (ch === ']') cls = false; else if (ch === '/' && !cls) break; j++; }
        j++; while (j < n && /[a-z]/i.test(src[j])) j++;
        push(src.slice(i, j)); i = j; continue;
      }
      if (last === ')') divOnLine = true;   // bara efter ')' kan '/' vara början på ett reguljärt uttryck (if (x) /re/)
    }
    push(c); i++;
  }
  return out.replace(/\n{2,}/g, '\n').trim();
}
export function minCss(src) {
  let out = '', i = 0, n = src.length;
  while (i < n) {
    const c = src[i];
    if (c === '/' && src[i + 1] === '*') { const e = src.indexOf('*/', i + 2); i = e < 0 ? n : e + 2; continue; }
    if (c === '"' || c === "'") { let j = i + 1; while (j < n && src[j] !== c) { if (src[j] === '\\') j++; j++; } out += src.slice(i, j + 1); i = j + 1; continue; }
    out += c; i++;
  }
  return out.split('\n').map((l) => l.trim()).filter(Boolean).join('\n');
}
