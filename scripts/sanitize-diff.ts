// Prova da sanitização: o HTML renderizado de cada post, antes e depois do filtro, tem de ser igual
// (a menos do que a lista remove de propósito). Os dados vêm de uma exportação JSON (não versionada):
//   [{ "id": "...", "published": true, "content": "<p>…" }, …]  ou  { "rows": [ … ] }
// Uso: node scripts/run-ts.mjs scripts/sanitize-diff.ts <export.json>
import { readFileSync } from 'node:fs';
import { parseMarkdown } from '../src/lib/markdown';
import { reescreverLinksDoConteudo } from '../src/lib/origem';
import { addHeadingIds } from '../src/utils/helpers';
import { sanitizeContent } from '../src/lib/sanitizeContent';

type Row = { id: string; published?: boolean; content: string | null };

function decode(v: string): string {
  return v.replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d, 10)))
    .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ').replace(/&rarr;/g, '→').replace(/&amp;/g, '&');
}

/** Forma canônica: atributos decodificados e ordenados, attr="" = attr, texto decodificado. */
function canon(html: string): string[] {
  const out: string[] = [];
  const re = /<(\/?)([a-zA-Z0-9]+)((?:\s+[^\s=>]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*\/?>|([^<]+)/g;
  for (const m of html.matchAll(re)) {
    if (m[4] !== undefined) { const t = decode(m[4]).replace(/\s+/g, ' '); if (t.trim()) out.push(t); continue; }
    const attrs = [...(m[3] ?? '').matchAll(/([^\s=>]+)(?:\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+)))?/g)]
      .map((a) => `${a[1].toLowerCase()}=${decode(a[3] ?? a[4] ?? a[5] ?? '')}`).sort();
    out.push(`<${m[1]}${m[2].toLowerCase()}${attrs.length ? ' ' + attrs.join(' ') : ''}>`);
  }
  return out;
}

const file = process.argv[2];
if (!file) { console.error('uso: sanitize-diff.ts <export.json>'); process.exit(2); }
const raw = JSON.parse(readFileSync(file, 'utf8'));
const rows: Row[] = Array.isArray(raw) ? raw : raw.rows;
let same = 0;
const changed: string[] = [];
for (const row of rows) {
  const before = reescreverLinksDoConteudo(addHeadingIds(await parseMarkdown(row.content ?? '')), 'blog-post');
  const after = sanitizeContent(before);
  const a = canon(before), b = canon(after);
  if (a.join('\n') === b.join('\n')) { same++; continue; }
  // primeiras diferenças, por posição
  const diffs: string[] = [];
  const max = Math.max(a.length, b.length);
  for (let i = 0, j = 0; i < max && diffs.length < 6; i++, j++) {
    if (a[i] === b[j]) continue;
    diffs.push(`    antes:  ${String(a[i]).slice(0, 160)}\n    depois: ${String(b[j]).slice(0, 160)}`);
    // realinha se o "depois" pulou um token (tag removida)
    if (a[i + 1] === b[j]) j--; else if (a[i] === b[j + 1]) j++;
  }
  changed.push(`${row.id} (${row.published ? 'publicado' : 'rascunho'}): ${a.length} → ${b.length} tokens\n${diffs.join('\n')}`);
}
console.log(`posts: ${rows.length} | iguais: ${same} | com diferença: ${changed.length}`);
for (const c of changed) console.log('\n' + c);
process.exitCode = changed.length ? 1 : 0;
