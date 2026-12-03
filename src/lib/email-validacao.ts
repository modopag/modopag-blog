// =============================================================================
// email-validacao.ts — REGRA ÚNICA de e-mail da modoPAG (04/12/2026)
// =============================================================================
// Formato (bloqueia) + sugestão de correção do domínio (NÃO bloqueia: o cliente pode manter).
// Sem rede, sem dependência, sem ambiente: o mesmo arquivo roda no Deno (edge functions), no Vite
// (checkout), no Astro (site e blog) e no node --test.
//
// CÓPIAS IDÊNTICAS (byte a byte) — mudou aqui, muda nas quatro:
//   checkout-modopag-v1  supabase/functions/_shared/email-validacao.ts   (canônica)
//   checkout-modopag-v1  src/lib/emailValidacao.ts
//   site-modopag         src/lib/email-validacao.ts
//   modopag-blog         src/lib/email-validacao.ts
// A guarda das duas cópias do checkout é supabase/tests/email_validacao_espelho_test.ts; site e blog
// têm o mesmo conjunto de casos (os vetores de VETORES_EMAIL abaixo) no teste de cada repo.
//
// O domínio que existe mas não recebe e-mail (sem MX nem A/AAAA) só se descobre no servidor:
// _shared/email-dominio.ts (track-lead, checkout-session-write, email-verificar).
// =============================================================================

export type MotivoFormatoEmail =
  | 'vazio'
  | 'espaco'
  | 'sem_arroba'
  | 'arroba_duplo'
  | 'local_vazio'
  | 'dominio_vazio'
  | 'ponto_duplo'
  | 'ponto_na_ponta'
  | 'sem_tld'
  | 'tld_invalido'
  | 'caractere_invalido'
  | 'longo_demais';

export const MENSAGEM_FORMATO_EMAIL: Record<MotivoFormatoEmail, string> = {
  vazio: 'Informe o e-mail',
  espaco: 'O e-mail não pode ter espaços',
  sem_arroba: 'Falta o @ no e-mail',
  arroba_duplo: 'O e-mail tem mais de um @',
  local_vazio: 'Falta o que vem antes do @',
  dominio_vazio: 'Falta o que vem depois do @',
  ponto_duplo: 'O e-mail tem dois pontos seguidos',
  ponto_na_ponta: 'O e-mail não pode ter ponto no começo, no fim ou junto do @',
  sem_tld: 'Confira o final do e-mail (ex.: .com ou .com.br)',
  tld_invalido: 'Confira o final do e-mail (ex.: .com ou .com.br)',
  caractere_invalido: 'O e-mail tem um caractere que não vale',
  longo_demais: 'E-mail longo demais',
};

export type ResultadoFormatoEmail =
  | { ok: true; email: string; local: string; dominio: string }
  | { ok: false; motivo: MotivoFormatoEmail; mensagem: string };

/** A frase do servidor quando o domínio não recebe e-mail (sem MX nem A/AAAA). */
export function mensagemDominioSemEmail(dominio: string): string {
  return `Confira o e-mail: o domínio ${dominio} não recebe e-mails`;
}

/** Minúsculo e sem espaço nas pontas. Não corrige nada além disso. */
export function normalizarEmail(v: unknown): string {
  return String(v ?? '').trim().toLowerCase();
}

const LOCAL_OK = /^[a-z0-9!#$%&'*+/=?^_`{|}~.-]+$/;
const ROTULO_OK = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/;
const TLD_OK = /^[a-z]{2,63}$/;

function falha(motivo: MotivoFormatoEmail): ResultadoFormatoEmail {
  return { ok: false, motivo, mensagem: MENSAGEM_FORMATO_EMAIL[motivo] };
}

/**
 * local@dominio.tld: sem espaço, um @ só, sem ponto duplo, sem ponto na ponta (do e-mail, do local
 * ou do domínio), domínio com pelo menos um ponto e TLD só de letras com 2 ou mais.
 */
export function validarFormatoEmail(v: unknown): ResultadoFormatoEmail {
  const e = normalizarEmail(v);
  if (!e) return falha('vazio');
  if (/\s/.test(e)) return falha('espaco');
  if (e.length > 254) return falha('longo_demais');
  const arrobas = e.split('@').length - 1;
  if (arrobas === 0) return falha('sem_arroba');
  if (arrobas > 1) return falha('arroba_duplo');
  const [local, dominio] = e.split('@');
  if (!local) return falha('local_vazio');
  if (!dominio) return falha('dominio_vazio');
  if (local.length > 64) return falha('longo_demais');
  if (local.includes('..') || dominio.includes('..')) return falha('ponto_duplo');
  if (local.startsWith('.') || local.endsWith('.') || dominio.startsWith('.') || dominio.endsWith('.')) return falha('ponto_na_ponta');
  if (!LOCAL_OK.test(local)) return falha('caractere_invalido');
  const rotulos = dominio.split('.');
  if (rotulos.length < 2) return falha('sem_tld');
  const tld = rotulos[rotulos.length - 1];
  for (const r of rotulos.slice(0, -1)) {
    if (!ROTULO_OK.test(r) || r.length > 63) return falha('caractere_invalido');
  }
  if (!TLD_OK.test(tld)) return /^[a-z0-9-]+$/.test(tld) ? falha('tld_invalido') : falha('caractere_invalido');
  return { ok: true, email: e, local, dominio };
}

/** Domínio (depois do @), normalizado; null sem @. Não valida. */
export function dominioDoEmail(v: unknown): string | null {
  const e = normalizarEmail(v);
  const i = e.lastIndexOf('@');
  if (i < 0 || i === e.length - 1) return null;
  return e.slice(i + 1);
}

// ── Sugestão de correção do domínio ─────────────────────────────────────────
// Provedores que valem a pena corrigir (alvos). Só domínios onde as pessoas TÊM caixa.
export const DOMINIOS_CONHECIDOS = [
  'gmail.com', 'hotmail.com', 'outlook.com', 'yahoo.com', 'yahoo.com.br', 'icloud.com',
  'uol.com.br', 'bol.com.br', 'hotmail.com.br', 'outlook.com.br', 'live.com', 'terra.com.br',
] as const;

// Domínios reais que NUNCA recebem sugestão, mesmo parecidos com um alvo (mail.com ≈ gmail.com).
const DOMINIOS_QUE_EXISTEM = new Set<string>([
  ...DOMINIOS_CONHECIDOS,
  'mail.com', 'email.com', 'me.com', 'mac.com', 'msn.com', 'live.com.br', 'aol.com', 'gmx.com', 'gmx.net',
  'protonmail.com', 'proton.me', 'ig.com.br', 'globo.com', 'globomail.com', 'r7.com', 'zipmail.com.br',
  'yahoo.co.uk', 'yahoo.es', 'yahoo.fr', 'hotmail.es', 'hotmail.fr', 'hotmail.it', 'outlook.es', 'outlook.pt',
  'googlemail.com', 'ymail.com', 'rocketmail.com', 'modopag.com.br',
]);

// Erros comuns vistos no Brasil (domínio digitado → domínio certo). Conferidos antes das regras gerais.
const ERROS_COMUNS: Record<string, string> = {
  'gamil.com': 'gmail.com', 'gmial.com': 'gmail.com', 'gmai.com': 'gmail.com', 'gmal.com': 'gmail.com',
  'gnail.com': 'gmail.com', 'gmail.co': 'gmail.com', 'gmail.con': 'gmail.com', 'gmail.comf': 'gmail.com',
  'gmail.com.br': 'gmail.com', 'gmail.cm': 'gmail.com', 'gmail.om': 'gmail.com', 'gmaill.com': 'gmail.com',
  'gmil.com': 'gmail.com', 'gmsil.com': 'gmail.com', 'gemail.com': 'gmail.com', 'gimail.com': 'gmail.com',
  'gmail.br': 'gmail.com', 'gmail.combr': 'gmail.com', 'gmail.cpm': 'gmail.com', 'gmail.vom': 'gmail.com',
  'hotmial.com': 'hotmail.com', 'hotmal.com': 'hotmail.com', 'hotnail.com': 'hotmail.com', 'hotmail.co': 'hotmail.com',
  'hotmail.con': 'hotmail.com', 'hotmai.com': 'hotmail.com', 'hotmil.com': 'hotmail.com', 'homail.com': 'hotmail.com',
  'hotmaill.com': 'hotmail.com', 'hotmail.cm': 'hotmail.com', 'hotmail.comf': 'hotmail.com', 'hotmeil.com': 'hotmail.com',
  'outlok.com': 'outlook.com', 'outlook.co': 'outlook.com', 'outlook.con': 'outlook.com', 'outloo.com': 'outlook.com',
  'outllok.com': 'outlook.com', 'outlook.cm': 'outlook.com', 'outlock.com': 'outlook.com', 'otlook.com': 'outlook.com',
  'yaho.com': 'yahoo.com', 'yahoo.co': 'yahoo.com', 'yahoo.con': 'yahoo.com', 'yhaoo.com': 'yahoo.com', 'yahooo.com': 'yahoo.com',
  'yaho.com.br': 'yahoo.com.br', 'yahoo.com.b': 'yahoo.com.br', 'yahoo.con.br': 'yahoo.com.br', 'yahoo.combr': 'yahoo.com.br',
  'yahoo.br': 'yahoo.com.br',
  'icloud.co': 'icloud.com', 'icloud.con': 'icloud.com', 'iclod.com': 'icloud.com', 'icoud.com': 'icloud.com',
  'icloud.com.br': 'icloud.com', 'icloud.cm': 'icloud.com', 'iclound.com': 'icloud.com',
  'uol.com': 'uol.com.br', 'uol.com.b': 'uol.com.br', 'uol.con.br': 'uol.com.br', 'uol.combr': 'uol.com.br', 'uol.br': 'uol.com.br',
  'uol.co.br': 'uol.com.br', 'uoll.com.br': 'uol.com.br',
  'bol.com': 'bol.com.br', 'bol.com.b': 'bol.com.br', 'bol.con.br': 'bol.com.br', 'bol.combr': 'bol.com.br', 'bol.br': 'bol.com.br',
  'bol.co.br': 'bol.com.br', 'boll.com.br': 'bol.com.br',
};

// TLD digitado errado no lugar de ".com" (o domínio-base é de um alvo .com).
const TLD_ERRADO_COM = new Set(['con', 'cm', 'comf', 'co', 'om', 'cpm', 'vom', 'xom', 'ocm', 'coom', 'comm', 'cim', 'cok']);
// TLD que não existe e sempre era ".com" (vale para qualquer domínio, não só os alvos).
const TLD_INEXISTENTE_COM = new Set(['con', 'comf', 'cpm', 'vom', 'xom', 'ocm', 'coom', 'comm', 'cim']);

/** Distância de Damerau-Levenshtein (com transposição de vizinhos). */
function distancia(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const d: number[][] = Array.from({ length: m + 1 }, (_, i) => Array.from({ length: n + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const custo = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + custo);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[m][n];
}

// Rótulo-base dos alvos que aceitam correção por semelhança (≥ 5 letras: uol/bol só pela lista acima).
const BASES_PARECIDAS: Array<{ base: string; com: string; comBr: string | null }> = [
  { base: 'gmail', com: 'gmail.com', comBr: 'gmail.com' },
  { base: 'hotmail', com: 'hotmail.com', comBr: 'hotmail.com.br' },
  { base: 'outlook', com: 'outlook.com', comBr: 'outlook.com.br' },
  { base: 'yahoo', com: 'yahoo.com', comBr: 'yahoo.com.br' },
  { base: 'icloud', com: 'icloud.com', comBr: 'icloud.com' },
];

/** Limpeza do que obviamente é digitação: vírgula no lugar de ponto, pontos repetidos ou na ponta. */
function limparDominio(d: string): string {
  return d.replace(/,/g, '.').replace(/\.{2,}/g, '.').replace(/^\.+|\.+$/g, '');
}

/**
 * Domínio conhecido com 1 letra errada no TLD ("gmail.ckm", "outlook.cpm", "yahoo.com.bt", "uol.com.vr"): mesmo
 * rótulo-base e TLD a uma edição (troca, falta, sobra ou inversão) do TLD certo. Só alvos de DOMINIOS_CONHECIDOS.
 */
function conhecidoComTldTrocado(d: string): string | null {
  const i = d.indexOf('.');
  if (i <= 0) return null;
  const base = d.slice(0, i);
  const tld = d.slice(i + 1);
  for (const k of DOMINIOS_CONHECIDOS) {
    const j = k.indexOf('.');
    if (k.slice(0, j) === base && distancia(tld, k.slice(j + 1)) === 1) return k;
  }
  return null;
}

function corrigirDominio(dominioDigitado: string): string | null {
  const d = limparDominio(dominioDigitado);
  if (!d) return null;
  if (DOMINIOS_QUE_EXISTEM.has(d)) return d === dominioDigitado ? null : d;
  if (ERROS_COMUNS[d]) return ERROS_COMUNS[d];

  // Sem ponto nenhum: "gmailcom", "hotmailcombr", "gmail".
  if (!d.includes('.')) {
    for (const alvo of BASES_PARECIDAS) {
      if (d === alvo.base || d === `${alvo.base}com`) return alvo.com;
      if (d === `${alvo.base}combr`) return alvo.comBr;
    }
    return null;
  }

  const tldTrocado = conhecidoComTldTrocado(d);
  if (tldTrocado) return tldTrocado;

  const rotulos = d.split('.');
  // ".con.br"/".cm.br"/".combr" → ".com.br" (não existem).
  if (rotulos.length >= 3 && ['con', 'cm', 'comf', 'om', 'cpm'].includes(rotulos[rotulos.length - 2]) && rotulos[rotulos.length - 1] === 'br') {
    const certo = [...rotulos.slice(0, -2), 'com', 'br'].join('.');
    return ERROS_COMUNS[certo] ?? certo;
  }
  if (rotulos[rotulos.length - 1] === 'combr') {
    const certo = [...rotulos.slice(0, -1), 'com', 'br'].join('.');
    return ERROS_COMUNS[certo] ?? certo;
  }

  // Base + TLD: "gmail.co", "empresa.con".
  const sufixoComBr = rotulos.length >= 3 && rotulos[rotulos.length - 2] === 'com' && rotulos[rotulos.length - 1] === 'br';
  const base = sufixoComBr ? rotulos.slice(0, -2).join('.') : rotulos.slice(0, -1).join('.');
  const tld = sufixoComBr ? 'com.br' : rotulos[rotulos.length - 1];

  // Rótulo-base parecido com um alvo (gamil, hotmial, outlok, yaho, iclod…), com TLD .com/.com.br ou TLD errado.
  if (!base.includes('.')) {
    for (const alvo of BASES_PARECIDAS) {
      const dist = distancia(base, alvo.base);
      const limite = alvo.base.length >= 7 ? 2 : 1;
      if (dist > limite) continue;
      if (dist === 0 && tld === 'com') return null; // já é o alvo .com (não chega aqui: está em DOMINIOS_QUE_EXISTEM)
      if (tld === 'com.br') return alvo.comBr;
      if (tld === 'com' || TLD_ERRADO_COM.has(tld) || tld === 'br' || distancia(tld, 'com') === 1) return tld === 'br' ? alvo.comBr : alvo.com;
    }
  }

  // TLD que não existe → ".com" (empresa.con → empresa.com). Não mexe em .co nem .cm (existem).
  if (TLD_INEXISTENTE_COM.has(tld)) return `${base}.com`;
  return d === dominioDigitado ? null : d;
}

/**
 * E-mail sugerido ("Você quis dizer …?") ou null. Nunca bloqueia: é só a oferta de um toque. Funciona
 * também com o formato inválido quando o erro é óbvio de digitação ("fulano@gmailcom", "fulano@gmail,com").
 */
export function sugerirEmail(v: unknown): string | null {
  const e = normalizarEmail(v).replace(/\s+/g, '');
  const i = e.lastIndexOf('@');
  if (i <= 0 || i === e.length - 1) return null;
  const local = e.slice(0, i).replace(/@/g, '');
  const dominio = e.slice(i + 1);
  const certo = corrigirDominio(dominio);
  if (!certo || certo === dominio) return null;
  const sugerido = `${local}@${certo}`;
  if (!validarFormatoEmail(sugerido).ok) return null;
  return sugerido === normalizarEmail(v) ? null : sugerido;
}

/** Texto da oferta. */
export function textoSugestaoEmail(sugerido: string): string {
  return `Você quis dizer ${sugerido}?`;
}

/**
 * Vetores de teste compartilhados pelos quatro repositórios (cada teste importa a cópia local e confere
 * estes casos). [entrada, formatoOk, sugestão esperada]
 */
export const VETORES_EMAIL: ReadonlyArray<readonly [string, boolean, string | null]> = [
  ['fulano@gmail.com', true, null],
  [' Fulano@Gmail.com ', true, null],
  ['fulano@gamil.com', true, 'fulano@gmail.com'],
  ['fulano@gmial.com', true, 'fulano@gmail.com'],
  ['fulano@gmai.com', true, 'fulano@gmail.com'],
  ['fulano@gmal.com', true, 'fulano@gmail.com'],
  ['fulano@gnail.com', true, 'fulano@gmail.com'],
  ['fulano@gmail.co', true, 'fulano@gmail.com'],
  ['fulano@gmail.con', true, 'fulano@gmail.com'],
  ['fulano@gmail.comf', true, 'fulano@gmail.com'],
  ['fulano@gmail.com.br', true, 'fulano@gmail.com'],
  ['fulano@gmail.cm', true, 'fulano@gmail.com'],
  ['fulano@hotmial.com', true, 'fulano@hotmail.com'],
  ['fulano@hotmal.com', true, 'fulano@hotmail.com'],
  ['fulano@hotnail.com', true, 'fulano@hotmail.com'],
  ['fulano@hotmail.co', true, 'fulano@hotmail.com'],
  ['fulano@hotmail.con', true, 'fulano@hotmail.com'],
  ['fulano@hotmail.com.br', true, null],
  ['fulano@hotmial.com.br', true, 'fulano@hotmail.com.br'],
  ['fulano@outlok.com', true, 'fulano@outlook.com'],
  ['fulano@outlook.co', true, 'fulano@outlook.com'],
  ['fulano@outlook.con', true, 'fulano@outlook.com'],
  ['fulano@outlook.com.br', true, null],
  ['fulano@yaho.com', true, 'fulano@yahoo.com'],
  ['fulano@yahoo.co', true, 'fulano@yahoo.com'],
  ['fulano@yaho.com.br', true, 'fulano@yahoo.com.br'],
  ['fulano@yahoo.com.br', true, null],
  ['fulano@icloud.co', true, 'fulano@icloud.com'],
  ['fulano@icloud.com', true, null],
  ['fulano@uol.com', true, 'fulano@uol.com.br'],
  ['fulano@uol.con.br', true, 'fulano@uol.com.br'],
  ['fulano@uol.com.br', true, null],
  ['fulano@bol.com', true, 'fulano@bol.com.br'],
  ['fulano@bol.con.br', true, 'fulano@bol.com.br'],
  ['fulano@bol.com.br', true, null],
  ['fulano@empresa.con', true, 'fulano@empresa.com'],
  ['fulano@empresa.comf', true, 'fulano@empresa.com'],
  ['fulano@empresa.con.br', true, 'fulano@empresa.com.br'],
  ['fulano@empresa.co', true, null],
  ['fulano@empresa.cm', true, null],
  ['fulano@empresa.com.br', true, null],
  ['fulano@mail.com', true, null],
  ['fulano@email.com', true, null],
  ['fulano@me.com', true, null],
  ['fulano@live.com', true, null],
  ['fulano.da-silva+loja@sub.empresa.com.br', true, null],
  // TLD com 1 letra errada em domínio conhecido (gmail.ckm apareceu em produção, 04/12/2026)
  ['fulano@gmail.ckm', true, 'fulano@gmail.com'],
  ['fulano@gmail.cpm', true, 'fulano@gmail.com'],
  ['fulano@gmail.cmo', true, 'fulano@gmail.com'],
  ['fulano@gmail.comm', true, 'fulano@gmail.com'],
  ['fulano@gmial.ckm', true, 'fulano@gmail.com'],
  ['fulano@hotmail.xom', true, 'fulano@hotmail.com'],
  ['fulano@hotmail.com.b', false, 'fulano@hotmail.com.br'],
  ['fulano@outlook.cpm', true, 'fulano@outlook.com'],
  ['fulano@yahoo.com.bt', true, 'fulano@yahoo.com.br'],
  ['fulano@icloud.clm', true, 'fulano@icloud.com'],
  ['fulano@uol.com.vr', true, 'fulano@uol.com.br'],
  ['fulano@terra.com.be', true, 'fulano@terra.com.br'],
  ['fulano@live.cpm', true, 'fulano@live.com'],
  ['fulano@empresa.ckm', true, null],
  ['fulano@hotmail.es', true, null],
  ['fulano@gmailcom', false, 'fulano@gmail.com'],
  ['fulano@gmail,com', false, 'fulano@gmail.com'],
  ['fulano@gmail.com.', false, 'fulano@gmail.com'],
  ['fulano@gmail..com', false, 'fulano@gmail.com'],
  ['fulano@hotmailcombr', false, 'fulano@hotmail.com.br'],
  ['', false, null],
  ['fulano', false, null],
  ['fulano@', false, null],
  ['@gmail.com', false, null],
  ['ful ano@gmail.com', false, null],
  ['fulano@@gmail.com', false, null],
  ['fulano@gm@il.com', false, null],
  ['.fulano@gmail.com', false, null],
  ['fulano.@gmail.com', false, null],
  ['ful..ano@gmail.com', false, null],
  ['fulano@.gmail.com', false, 'fulano@gmail.com'],
  ['fulano@gmail.c', false, null],
  ['fulano@gmail.c0m', false, 'fulano@gmail.com'],
  ['fulano@-gmail.com', false, 'fulano@gmail.com'],
  ['fulano@gmaíl.com', false, 'fulano@gmail.com'],
];
