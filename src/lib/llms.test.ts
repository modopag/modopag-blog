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
