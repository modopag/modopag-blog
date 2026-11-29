// Rodar: node --test src/lib/linkGuards.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isPassThroughLink } from './linkGuards.ts';

function link(href: string | null, attrs: string[] = []) {
  return {
    hasAttribute: (name: string) => attrs.includes(name),
    getAttribute: (name: string) => (name === 'href' ? href : null),
  };
}

test('download, data-astro-reload, blob: e data: passam direto', () => {
  assert.equal(isPassThroughLink(link('blob:https://blog.modopag.com.br/1f2e', ['download'])), true);
  assert.equal(isPassThroughLink(link('blob:https://blog.modopag.com.br/1f2e')), true, 'blob: mesmo sem download');
  assert.equal(isPassThroughLink(link('data:image/png;base64,AAAA')), true);
  assert.equal(isPassThroughLink(link(' DATA:text/plain,oi')), true);
  assert.equal(isPassThroughLink(link('/arquivo.pdf', ['download'])), true);
  assert.equal(isPassThroughLink(link('/ferramentas/', ['data-astro-reload'])), true);
});

test('links comuns continuam interceptáveis', () => {
  assert.equal(isPassThroughLink(link('/ferramentas/')), false);
  assert.equal(isPassThroughLink(link('https://exemplo.com/')), false);
  assert.equal(isPassThroughLink(link('#topo')), false);
  assert.equal(isPassThroughLink(link(null)), false);
});

test('os dois scripts que interceptam links usam a regra', async () => {
  const { readFileSync } = await import('node:fs');
  const layout = readFileSync('src/layouts/BaseLayout.astro', 'utf8');
  const exit = readFileSync('src/components/ExitModal.astro', 'utf8');
  for (const [name, code] of [['BaseLayout', layout], ['ExitModal', exit]]) {
    assert.ok(code.includes("from '../lib/linkGuards'"), `${name} importa linkGuards`);
    assert.ok(code.includes('isPassThroughLink(link)'), `${name} usa isPassThroughLink`);
  }
});
