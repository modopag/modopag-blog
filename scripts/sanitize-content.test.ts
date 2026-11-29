// Regressão da sanitização: node scripts/run-ts.mjs scripts/sanitize-content.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sanitizeContent as s } from '../src/lib/sanitizeContent';

const attacks: Array<[string, string, RegExp]> = [
  ['script', '<p>a</p><script>alert(1)</script>', /script|alert/i],
  ['img onerror', '<img src="https://x.com/a.png" onerror="alert(1)">', /onerror|alert/i],
  ['a javascript:', '<a href="javascript:alert(1)">x</a>', /javascript/i],
  ['a entidade', '<a href="jav&#x61;script:alert(1)">x</a>', /script|alert/i],
  ['a tab no esquema', '<a href="java\tscript:alert(1)">x</a>', /script|alert/i],
  ['a data:', '<a href="data:text/html,<script>1</script>">x</a>', /data:|script/i],
  ['a protocol-relative', '<a href="//evil.com">x</a>', /evil/],
  ['iframe outro domínio', '<iframe src="https://evil.com/x"></iframe><p>ok</p>', /iframe|evil/i],
  ['iframe srcdoc', '<iframe srcdoc="<script>1</script>" src="https://www.youtube.com/embed/abc"></iframe>', /srcdoc|script/i],
  ['svg onload', '<svg onload="alert(1)"><circle/></svg>', /svg|onload|alert/i],
  ['style tag', '<style>body{display:none}</style><p>x</p>', /style|display/i],
  ['style com url', '<table style="background:url(javascript:alert(1))"><tr><td>a</td></tr></table>', /url|javascript/i],
  ['style no p', '<p style="position:fixed;inset:0">x</p>', /style|fixed/i],
  ['form', '<form action="https://evil.com"><input name="cpf"></form>', /form|input|evil/i],
  ['img http', '<img src="http://x.com/a.png">', /http:/],
  ['comentário', '<!-- <script>1</script> --><p>a</p>', /script|<!--/],
  ['object', '<object data="x.swf"></object>', /object|swf/i],
  ['meta refresh', '<meta http-equiv="refresh" content="0;url=https://evil.com">', /meta|evil/i],
];

for (const [name, input, bad] of attacks) {
  test(`neutraliza: ${name}`, () => {
    const out = s(input);
    assert.doesNotMatch(out, bad, out);
  });
}

test('mantém o que o Tiptap grava', () => {
  const ok = [
    '<p>Texto <strong>forte</strong> e <em>ênfase</em>.</p>',
    '<h2 id="como-funciona">Como funciona</h2>',
    '<ul><li><p>item</p></li></ul><ol><li><p>um</p></li></ol>',
    '<blockquote><p>dica</p></blockquote><hr><p><code>x = 1</code></p>',
    '<table style="min-width: 75px;"><colgroup><col style="min-width: 25px;"></colgroup><tbody><tr><th colspan="1" rowspan="1"><p>A</p></th><td colspan="1" rowspan="1"><p>B</p></td></tr></tbody></table>',
    '<a target="_blank" rel="noopener noreferrer nofollow" class="text-primary underline" href="https://www.gov.br/receita">Receita</a>',
    '<a href="/maquininhas/melhor">interno</a>',
    '<img class="max-w-full h-auto rounded-lg" src="https://acxelejbtjjkttfwrdbi.supabase.co/storage/v1/object/public/blog-images/a.png" alt="Foto">',
    '<div data-youtube-video=""><iframe class="mp-youtube-embed w-full aspect-video" width="640" height="480" allowfullscreen="true" src="https://www.youtube-nocookie.com/embed/Rm6WfxDQfa0?si=yuk0n"></iframe></div>',
  ];
  // data-youtube-video="" e data-youtube-video são o mesmo atributo vazio.
  const same = (html: string) => html.replace(/data-youtube-video=""/g, 'data-youtube-video');
  for (const html of ok) assert.equal(same(s(html)), same(html));
});

test('iframe do YouTube perde os atributos de configuração do Tiptap', () => {
  const out = s('<iframe width="640" autoplay="false" loop="false" origin="" start="0" src="https://www.youtube.com/embed/abc"></iframe>');
  assert.equal(out, '<iframe width="640" src="https://www.youtube.com/embed/abc"></iframe>');
});

test('tag desconhecida sai e o texto fica; div só com atributos permitidos', () => {
  assert.equal(s('<p><span style="color:red">texto</span></p>'), '<p>texto</p>');
  assert.equal(s('<div style="margin:0" class="mp-banner">x</div>'), '<div class="mp-banner">x</div>');
});

test('banner: div/p só com classes mp-banner*', () => {
  assert.equal(s('<div class="mp-banner"><p class="mp-banner__title">T</p></div>'), '<div class="mp-banner"><p class="mp-banner__title">T</p></div>');
  assert.equal(s('<p class="fixed inset-0">x</p>'), '<p>x</p>');
  assert.equal(s('<div class="mp-banner hidden">x</div>'), '<div>x</div>');
});
