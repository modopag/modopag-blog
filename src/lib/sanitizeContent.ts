/**
 * Sanitização do HTML dos posts (P1, decisões do Vitor em 29/11/2026).
 * Proposta: ~/Developer/modopag/relatorios/blog-studio-proposta-sanitizacao-conteudo.md
 *
 * O conteúdo vem do painel (Tiptap) e entra na página com set:html. Este filtro protege o leitor
 * qualquer que seja a origem do HTML (painel, banco ou API): só passa a lista abaixo; o resto sai.
 * `calculator_code` fica FORA deste filtro (é código de ferramenta, com regras próprias).
 *
 * Desvio consciente da proposta para não mudar nada visível: `class` fica em a, img e iframe
 * (o Tiptap grava classes do Tailwind como w-full/aspect-video/rounded-lg, que dão a aparência),
 * e `style` só é aceito como `min-width: Npx` em table/col (largura de coluna do Tiptap).
 */
import * as xssModule from 'xss';

// xss é CommonJS. No bundle (Vite/Worker) os nomes vêm direto; no Node puro (scripts de teste)
// eles ficam em `default` (o module.exports). Os dois caminhos levam ao mesmo objeto.
type XssModule = typeof xssModule;
const xssDefault = (xssModule as unknown as { default?: XssModule }).default;
const lib: XssModule = xssDefault && typeof xssDefault.FilterXSS === 'function' ? xssDefault : xssModule;
const { FilterXSS, escapeAttrValue, safeAttrValue: defaultSafeAttrValue } = lib;

const ALLOW: Record<string, string[]> = {
  p: ['class'], br: [], hr: [],
  h2: ['id'], h3: ['id'], h4: ['id'],
  strong: [], em: [], code: [], pre: [], blockquote: [],
  ul: [], ol: [], li: [],
  table: ['style'], colgroup: [], col: ['style'], thead: [], tbody: [], tfoot: [], tr: [],
  th: ['colspan', 'rowspan'], td: ['colspan', 'rowspan'],
  a: ['href', 'target', 'rel', 'class'],
  img: ['src', 'alt', 'class', 'width', 'height', 'loading'],
  div: ['data-youtube-video', 'class'],
  iframe: ['src', 'width', 'height', 'allow', 'allowfullscreen', 'title', 'class'],
};

const YOUTUBE_EMBED = /^https:\/\/www\.youtube(?:-nocookie)?\.com\/embed\/[A-Za-z0-9_-]+(?:[?#][^\s"'<>]*)?$/;
const MIN_WIDTH_ONLY = /^\s*min-width:\s*\d{1,4}px;?\s*$/i;
const CLASS_TOKEN = /^[A-Za-z0-9_:/.[\]%-]+$/;
const REL_TOKENS = new Set(['noopener', 'noreferrer', 'nofollow', 'sponsored', 'ugc']);

function decodeEntities(value: string): string {
  return value
    .replace(/&#x([0-9a-f]+);?/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);?/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&colon;/gi, ':').replace(/&tab;/gi, '\t').replace(/&newline;/gi, '\n')
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
}

/** URL sem espaços/controles escondidos (o navegador ignora \t \n no esquema: "java\tscript:"). */
function cleanUrl(value: string): string {
  // eslint-disable-next-line no-control-regex
  return decodeEntities(value).replace(/[\u0000- \u007f-\u009f]/g, '');
}

function hrefOk(value: string): boolean {
  const v = cleanUrl(value);
  return /^https?:\/\//i.test(v) || (v.startsWith('/') && !v.startsWith('//')) || v.startsWith('#');
}

function imgSrcOk(value: string): boolean {
  const v = cleanUrl(value);
  return /^https:\/\//i.test(v) || (v.startsWith('/') && !v.startsWith('//'));
}

/** Atributo validado e reescapado; null = remove o atributo. */
function attr(tag: string, name: string, value: string): string | null {
  switch (`${tag}.${name}`) {
    case 'a.href': return hrefOk(value) ? value.trim() : null;
    case 'a.target': return value.trim() === '_blank' ? '_blank' : null;
    case 'a.rel': {
      const tokens = value.toLowerCase().split(/\s+/).filter((t) => REL_TOKENS.has(t));
      return tokens.length ? tokens.join(' ') : null;
    }
    case 'img.src': return imgSrcOk(value) ? value.trim() : null;
    case 'iframe.src': return YOUTUBE_EMBED.test(cleanUrl(value)) ? value.trim() : null;
    case 'table.style': case 'col.style': return MIN_WIDTH_ONLY.test(decodeEntities(value)) ? value : null;
    case 'img.width': case 'img.height': case 'iframe.width': case 'iframe.height':
    case 'td.colspan': case 'td.rowspan': case 'th.colspan': case 'th.rowspan':
      return /^\d{1,4}$/.test(value.trim()) ? value.trim() : null;
    case 'img.loading': return value === 'lazy' || value === 'eager' ? value : null;
    case 'iframe.allowfullscreen': return value === '' || value === 'true' || value === 'allowfullscreen' ? value : null;
    case 'div.data-youtube-video': return '';
    case 'h2.id': case 'h3.id': case 'h4.id': return /^[A-Za-z0-9_-]{1,200}$/.test(value) ? value : null;
    // div e p só aceitam as classes do banner (mp-banner*), definidas no global.css do blog.
    case 'div.class': case 'p.class': {
      const tokens = value.split(/\s+/).filter(Boolean);
      return tokens.length && tokens.every((t) => /^mp-banner(?:__[a-z]+)?$/.test(t)) ? value : null;
    }
    case 'a.class': case 'img.class': case 'iframe.class': {
      const tokens = value.split(/\s+/).filter(Boolean);
      return tokens.length && tokens.every((t) => CLASS_TOKEN.test(t)) ? value : null;
    }
    default: return value; // alt, title, allow: texto puro, reescapado abaixo
  }
}

function createFilter(): InstanceType<typeof FilterXSS> {
  // iframe recusado (fora do YouTube) sai inteiro: abertura E fechamento.
  let droppingIframe = 0;
  return new FilterXSS({
    whiteList: ALLOW,
    stripIgnoreTag: true,
    stripIgnoreTagBody: ['script', 'style', 'noscript', 'template', 'svg', 'math', 'object', 'embed'],
    allowCommentTag: false,
    css: false,
    onTag(tag, html, options) {
      if (tag !== 'iframe') return undefined;
      if (options.isClosing) {
        if (droppingIframe > 0) { droppingIframe--; return ''; }
        return undefined;
      }
      const src = /\bsrc\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(html);
      const value = src ? (src[2] ?? src[3] ?? src[4] ?? '') : '';
      if (!YOUTUBE_EMBED.test(cleanUrl(value))) { droppingIframe++; return ''; }
      return undefined;
    },
    // Atributo permitido mas com valor recusado sai inteiro (sem sobrar `class` ou `href` vazio).
    onTagAttr(tag, name, value) {
      if ((ALLOW[tag] ?? []).includes(name) && attr(tag, name, value) === null) return '';
      return undefined;
    },
    safeAttrValue(tag, name, value, cssFilter) {
      const checked = attr(tag, name, value);
      if (checked === null) return '';
      // A validação padrão da biblioteca roda por cima (dupla checagem de href/src).
      if (name === 'href' || name === 'src') return defaultSafeAttrValue(tag, name, checked, cssFilter);
      return escapeAttrValue(checked);
    },
    onIgnoreTagAttr() { return ''; },
  });
}

/** HTML do post pronto para set:html. */
export function sanitizeContent(html: string): string {
  if (!html) return '';
  return createFilter().process(html);
}
