// Regra única de e-mail no blog: node scripts/run-ts.mjs scripts/email-validacao.test.ts   (ou npm test)
//
// src/lib/email-validacao.ts é CÓPIA IDÊNTICA da canônica do checkout
// (checkout-modopag-v1/supabase/functions/_shared/email-validacao.ts). Confere todos os vetores compartilhados
// (VETORES_EMAIL: formato e sugestão), o cabeçalho/hash da cópia, o lead da base (leadNaBase) e que as telas do
// blog usam a regra.
//
// Mutações conferidas à mão (cada uma deixou este teste VERMELHO e foi desfeita):
//   1. CommentForm.tsx: trocar `if (!formato.ok) newErrors.email` por `if (false) newErrors.email`
//   2. WhatsAppLeadCapture.tsx: tirar o `return` do `if (!formato.ok) { … }` do handleSubmit
//   3. LeadCaptureForm.astro: tirar o `ev.stopImmediatePropagation();` do submit em captura
//   4. leadNaBase.ts: `em: lead.email.trim().toLowerCase()` (volta a mandar e-mail inválido)
//   5. email-validacao.ts: 'gamil.com' → 'gmail.com.br' na lista de erros comuns
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import * as regra from '../src/lib/email-validacao';
import { emailValidoOuNada, leadTemContato, payloadDoLead } from '../src/lib/leadNaBase';

const ler = (p: string) => readFileSync(p, 'utf8');

test('vetores compartilhados: formato e sugestão', () => {
  assert.ok(regra.VETORES_EMAIL.length >= 60);
  for (const [entrada, formatoOk, sugestao] of regra.VETORES_EMAIL) {
    assert.equal(regra.validarFormatoEmail(entrada).ok, formatoOk, `formato ${JSON.stringify(entrada)}`);
    assert.equal(regra.sugerirEmail(entrada), sugestao, `sugestão ${JSON.stringify(entrada)}`);
  }
  assert.equal(regra.textoSugestaoEmail('fulano@gmail.com'), 'Você quis dizer fulano@gmail.com?');
});

test('a cópia é a canônica (cabeçalho e hash registrado)', () => {
  const texto = ler('src/lib/email-validacao.ts');
  assert.ok(texto.startsWith('// =============================================================================\n// email-validacao.ts — REGRA ÚNICA de e-mail da modoPAG'));
  // Mudou a regra? Atualize as 4 cópias (ver cabeçalho) e este hash junto.
  assert.equal(createHash('sha1').update(texto).digest('hex'), 'd8d773f70938bba57a3157b0dcb230252b5e6830');
});

test('leadNaBase: só e-mail válido vai; inválido sai e o telefone segue', () => {
  assert.equal(emailValidoOuNada(' Fulano@Gmail.com '), 'fulano@gmail.com');
  assert.equal(emailValidoOuNada('fulano@gmail'), undefined);
  assert.equal(emailValidoOuNada('ful ano@gmail.com'), undefined);
  const p = payloadDoLead('newsletter', { email: 'fulano@gmail', phone: '(71) 98147-0573' }, {}, 'https://blog.modopag.com.br/x', 1, 'abc') as { user_data: Record<string, unknown> };
  assert.equal(p.user_data.em, undefined);
  assert.equal(p.user_data.ph, '71981470573');
  const ok = payloadDoLead('newsletter', { email: 'Fulano@Gmail.com' }, {}, 'u', 1, 'abc') as { user_data: Record<string, unknown> };
  assert.equal(ok.user_data.em, 'fulano@gmail.com');
  assert.equal(leadTemContato({ email: 'fulano@gmail.com' }), true);
  assert.equal(leadTemContato({ email: 'fulano@gmail', phone: '71981470573' }), true);
  assert.equal(leadTemContato({ email: 'fulano@gmail', phone: '' }), false);
  assert.equal(leadTemContato({ email: '', phone: '123' }), false);
});

test('CommentForm usa a regra', () => {
  const s = ler('src/components/CommentForm.tsx');
  assert.ok(s.includes("import { validarFormatoEmail } from '@/lib/email-validacao';"));
  assert.ok(!s.includes('function isValidEmail'));
  assert.ok(s.includes("if (!formato.ok) newErrors.email = formato.motivo === 'vazio' ? 'E-mail é obrigatório' : formato.mensagem;"));
  assert.ok(s.includes('<SugestaoEmail') && s.includes('onBlur={() => setSugestaoVisivel(true)}'));
});

test('WhatsAppLeadCapture usa a regra (formato bloqueia; sugestão no blur e na tentativa)', () => {
  const s = ler('src/components/WhatsAppLeadCapture.tsx');
  assert.ok(s.includes("import { validarFormatoEmail } from '@/lib/email-validacao';"));
  assert.ok(/const formato = validarFormatoEmail\(formData\.email\)\s*\n\s*if \(!formato\.ok\) \{\s*\n\s*setErroEmail\(formato\.mensagem\)\s*\n\s*setSugestaoVisivel\(true\)\s*\n\s*return\s*\n\s*\}/.test(s));
  assert.ok(s.includes('<SugestaoEmail email={formData.email}'));
  assert.ok(s.includes('onBlur={field === "email" ? () => setSugestaoVisivel(true) : undefined}'));
});

test('LeadCaptureForm usa a regra (submit em captura para o envio; sugestão no focusout)', () => {
  const s = ler('src/components/LeadCaptureForm.astro');
  assert.ok(s.includes("import { sugerirEmail, textoSugestaoEmail, validarFormatoEmail } from '@/lib/email-validacao';"));
  assert.ok(/const formato = validarFormatoEmail\(p\.campo\.value\);[\s\S]{0,300}ev\.preventDefault\(\);\s*\n\s*ev\.stopImmediatePropagation\(\);/.test(s));
  assert.ok(s.includes('}, true);'));
  assert.ok(s.includes("document.addEventListener('focusout'"));
  assert.ok(s.includes('data-email-sugestao aria-live="polite"'));
});

test('SugestaoEmail: botão type="button" e aria-live', () => {
  const s = ler('src/components/SugestaoEmail.tsx');
  assert.ok(s.includes('const sugerido = visivel ? sugerirEmail(email) : null;'));
  assert.ok(s.includes('type="button"') && s.includes('aria-live="polite"'));
});

test('leadNaBase usa a regra', () => {
  const s = ler('src/lib/leadNaBase.ts');
  assert.ok(s.includes('em: emailValidoOuNada(lead.email),'));
  assert.ok(s.includes('if (!leadTemContato(lead)) return;'));
});
