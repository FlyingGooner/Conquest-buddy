// nav.js – ren Bakåt-logik (samma mönster som Task buddy). Ingen DOM och ingen lagring: testas i Node (tools/tests/nav.node.mjs).
// Lager, översta först: bekräftelse (sheet2), ark (sheet: meny, fördelning), byggläget (build), markeringen (sel).
export function topLayer(S) {
  if (S.sheet2) return 'sheet2';
  if (S.sheet) return 'sheet';
  if (S.build) return 'build';
  if (S.sel && S.sel.size) return 'sel';
  return null;
}
export const layerDepth = (S) => (S.sheet2 ? 1 : 0) + (S.sheet ? 1 : 0) + (S.build ? 1 : 0) + (S.sel && S.sel.size ? 1 : 0);
// Stänger det översta lagret. Returnerar true om något stängdes.
export function closeTop(S) {
  const l = topLayer(S);
  if (l === 'sheet2') S.sheet2 = null;
  else if (l === 'sheet') S.sheet = null;
  else if (l === 'build') S.build = null;
  else if (l === 'sel') S.sel.clear();
  return l !== null;
}
