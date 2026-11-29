// Rodar: node --test src/lib/preview.test.ts  (Node 24 remove os tipos sozinho)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyPreviewHeaders, isPreviewToken, loadPreviewPost } from './preview.ts';

const TOKEN = 'a'.repeat(40) + 'B-_';

test('formato do token: 43 caracteres base64url', () => {
  assert.equal(isPreviewToken(TOKEN), true);
  assert.equal(isPreviewToken('true'), false); // botão antigo (?preview=true)
  assert.equal(isPreviewToken(TOKEN + 'x'), false);
  assert.equal(isPreviewToken("x' or 1=1--" + 'a'.repeat(32)), false);
  assert.equal(isPreviewToken(null), false);
});

test('cabeçalhos do preview: sem cache, noindex, sem referer, sem X-Blog-Cache', () => {
  const h = new Headers({ 'Cache-Control': 'public, max-age=0, s-maxage=60', 'X-Blog-Cache': 'MISS' });
  applyPreviewHeaders(h);
  assert.equal(h.get('Cache-Control'), 'private, no-store, max-age=0');
  assert.equal(h.get('X-Robots-Tag'), 'noindex, nofollow');
  assert.equal(h.get('Referrer-Policy'), 'no-referrer');
  assert.equal(h.get('X-Blog-Cache'), null);
});

test('loadPreviewPost: formato inválido não chama o banco; erro e null viram null', async () => {
  let calls = 0;
  const rpc = async () => { calls++; return { id: 'p' }; };
  assert.equal(await loadPreviewPost('true', 'c', 's', rpc), null);
  assert.equal(calls, 0);
  assert.deepEqual(await loadPreviewPost(TOKEN, 'c', 's', rpc), { id: 'p' });
  assert.equal(calls, 1);
  assert.equal(await loadPreviewPost(TOKEN, 'c', 's', async () => null), null);
  assert.equal(await loadPreviewPost(TOKEN, 'c', 's', async () => { throw new Error('rede'); }), null);
});
