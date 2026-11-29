// Rodar: node --test src/lib/llms.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildLlmsTxt } from './llms.ts';

const categories = [
  { id: 'c1', name: 'Ferramentas', slug: 'ferramentas', description: 'Geradores e calculadoras grátis.' },
  { id: 'c2', name: 'Maquininhas', slug: 'maquininhas', description: null },
  { id: 'c3', name: 'Vazia', slug: 'vazia' },
];
const posts = [
  { title: 'Gerador de Código de Barras Online Grátis', slug: 'gerador-codigo-de-barras-online', description: 'Crie EAN-13\nem segundos.', category_id: 'c1' },
  { title: 'Melhor [maquininha] para MEI', slug: 'melhor-maquininha-mei', description: '', category_id: 'c2' },
  { title: 'Sem categoria', slug: 'x', description: 'y', category_id: null },
];

test('formato llmstxt.org: H1, citação, seções e links Markdown', () => {
  const txt = buildLlmsTxt(categories, posts);
  const lines = txt.split('\n');
  assert.equal(lines[0], '# Blog modoPAG');
  assert.ok(lines[2].startsWith('> '));
  assert.ok(txt.includes('## Ferramentas'));
  assert.ok(txt.includes('- [Gerador de Código de Barras Online Grátis](https://blog.modopag.com.br/ferramentas/gerador-codigo-de-barras-online/): Crie EAN-13 em segundos.'));
  assert.ok(txt.includes('- [Melhor maquininha para MEI](https://blog.modopag.com.br/maquininhas/melhor-maquininha-mei/)\n'), 'sem descrição: sem dois-pontos; colchetes saem do título');
  assert.ok(!txt.includes('## Vazia'), 'categoria sem post não aparece');
  assert.ok(!txt.includes('Sem categoria'), 'post sem categoria não tem URL válida');
  const links = txt.match(/^- \[[^\]]+\]\(https:\/\/[^)]+\)/gm) ?? [];
  assert.ok(links.length >= 5, `links: ${links.length}`);
});

test('sem taxas, percentuais ou ano fixo; com acentos', () => {
  const txt = buildLlmsTxt(categories, posts);
  assert.ok(!/\d+,\d+%|\d+%|\(20\d\d\)/.test(txt), 'nenhuma taxa ou ano fixo');
  assert.ok(txt.includes('português') && txt.includes('Máquina de Cartão Boa'));
});

test('páginas fixas: inicial e páginas das categorias com post (ferramentas incluída)', () => {
  const txt = buildLlmsTxt(categories, posts);
  assert.ok(txt.includes('## Páginas do blog'));
  assert.ok(txt.includes('- [Página inicial](https://blog.modopag.com.br/): '));
  assert.ok(txt.includes('- [Ferramentas](https://blog.modopag.com.br/ferramentas/): Geradores e calculadoras grátis.'));
  assert.ok(txt.includes('- [Maquininhas](https://blog.modopag.com.br/maquininhas/): todos os artigos de Maquininhas'));
  assert.ok(!txt.includes('https://blog.modopag.com.br/vazia/'), 'categoria sem post não entra');
  assert.ok(txt.indexOf('## Páginas do blog') < txt.indexOf('## Ferramentas'));
});

test('Optional aponta o llms.txt do site principal para taxas atuais', () => {
  const txt = buildLlmsTxt(categories, posts);
  const optional = txt.slice(txt.indexOf('## Optional'));
  assert.ok(optional.includes('- [llms.txt do site da modoPAG](https://modopag.com.br/llms.txt): produtos, planos e taxas atuais da modoPAG'));
  assert.ok(optional.includes('https://modopag.com.br/politicas-de-privacidade/'));
});

test('cache de 1 hora no navegador e no edge', async () => {
  const { LLMS_CACHE_CONTROL } = await import('./llms.ts');
  assert.equal(LLMS_CACHE_CONTROL, 'public, max-age=3600, s-maxage=3600');
});
