// Rodar: node --test src/lib/redirects.test.ts  (Node 24 remove os tipos sozinho)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { postPath, resolvePostRedirect } from './redirects.ts';

const table: Record<string, string> = {
  '/ferramentas/gerador-codigo/': '/calculadoras/gerador-codigo/',
  '/a/externo/': 'https://evil.example/x/',
  '/a/protocolo-relativo/': '//evil.example/x/',
  '/a/mesmo/': '/a/mesmo/',
};
const lookup = async (p: string) => table[p] ?? null;

test('caminho do post no formato do painel', () => {
  assert.equal(postPath('ferramentas', 'gerador-codigo'), '/ferramentas/gerador-codigo/');
});

test('acha o destino e preserva a query', async () => {
  assert.equal(await resolvePostRedirect('ferramentas', 'gerador-codigo', '', lookup), '/calculadoras/gerador-codigo/');
  assert.equal(await resolvePostRedirect('ferramentas', 'gerador-codigo', '?utm_source=x', lookup), '/calculadoras/gerador-codigo/?utm_source=x');
});

test('sem registro: null (segue o 404)', async () => {
  assert.equal(await resolvePostRedirect('x', 'y', '', lookup), null);
});

test('nunca redireciona para fora do blog nem para o mesmo endereço', async () => {
  assert.equal(await resolvePostRedirect('a', 'externo', '', lookup), null);
  assert.equal(await resolvePostRedirect('a', 'protocolo-relativo', '', lookup), null);
  assert.equal(await resolvePostRedirect('a', 'mesmo', '', lookup), null);
});

test('erro na consulta (ex.: tabela ainda não criada) não quebra a página', async () => {
  assert.equal(await resolvePostRedirect('a', 'b', '', async () => { throw new Error('relation does not exist'); }), null);
});
