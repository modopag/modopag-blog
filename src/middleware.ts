import { defineMiddleware } from 'astro:middleware';
import { applyPreviewHeaders } from './lib/preview';

// Migração Vercel → Cloudflare (30/10/2026).
//
// 1) Proxy de imagens do Supabase Storage em /img/* (na Vercel era um rewrite
//    do vercel.json). Vive no middleware, não numa rota: com
//    `trailingSlash: 'always'` uma rota /img/[...path] não casa
//    "/img/posts/foo.webp" (sem barra final) e cai na 404. Cache no edge
//    (caches.default) + Cache-Control imutável, como antes.
// 2) HTML/XML: edge 60 s (+30 s SWR) e navegador sempre revalidando; a zona
//    tem browser_cache_ttl de 4 h e por isso existe a Cache Rule "respeitar a
//    origem" para o host. Assets com hash (/_astro/*) seguem imutáveis pelo
//    public/_headers.
const SUPABASE_BUCKET_URL =
  'https://acxelejbtjjkttfwrdbi.supabase.co/storage/v1/object/public/blog-images';

async function proxyImagem(request: Request, pathname: string): Promise<Response> {
  const subpath = pathname
    .slice('/img/'.length)
    .split('/')
    .map((seg) => encodeURIComponent(decodeURIComponent(seg)))
    .join('/');
  if (!subpath) return new Response('Not Found', { status: 404 });
  const cache = (globalThis as { caches?: { default: Cache } }).caches?.default;
  const cacheKey = new Request(new URL(pathname, request.url).toString(), { method: 'GET' });
  if (cache) {
    const cached = await cache.match(cacheKey);
    if (cached) return cached;
  }
  const upstream = await fetch(`${SUPABASE_BUCKET_URL}/${subpath}`, {
    // @ts-expect-error — opção só do runtime da Cloudflare
    cf: { cacheTtl: 31536000, cacheEverything: true },
  });
  if (!upstream.ok) return new Response('Image not found', { status: upstream.status });
  const headers = new Headers(upstream.headers);
  headers.set('Cache-Control', 'public, max-age=31536000, immutable');
  headers.set('X-Proxy-Source', 'supabase-storage');
  const response = new Response(upstream.body, { status: upstream.status, headers });
  if (cache) cache.put(cacheKey, response.clone()).catch(() => {});
  return response;
}

// Cache de HTML no edge. Rota de Worker não passa pelo cache da CDN (a Cache Rule da zona para o
// host não alcança o HTML), então o cache é feito aqui com a Cache API (caches.default), por data
// center. Chave = URL sem query (o HTML não depende de utm/origem). Só GET 200.
//
// Desempenho (29/11/2026): guarda por até 1 dia e serve na hora; depois de FRESH_S a cópia fica
// "velha": continua sendo servida, e o Worker renderiza de novo em segundo plano
// (stale-while-revalidate feito à mão: a Cache API não suporta a diretiva). Publicar, editar ou
// despublicar limpa as URLs no edge inteiro pelo purge da zona (função do painel).
// Navegador sempre revalida (max-age=0).
const EDGE_STORE_S = 86_400;          // quanto a cópia fica guardada no edge
const FRESH_S_HTML = 300;             // até aqui: HIT; depois: STALE + nova renderização em segundo plano
const FRESH_S_FEED = 120;             // /rss.xml: cache curto
const CACHED_AT = 'X-Blog-Cached-At';
// Cópia gerada por outro build aponta para CSS/JS que não existem mais (404 depois do deploy):
// é tratada como MISS, nunca servida como STALE.
declare const __BLOG_BUILD_ID__: string;
const BUILD_ID = typeof __BLOG_BUILD_ID__ === 'string' ? __BLOG_BUILD_ID__ : 'dev';
const CACHED_BUILD = 'X-Blog-Build';

function chaveDeCache(url: URL): Request {
  const limpa = new URL(url.toString());
  limpa.search = '';
  limpa.hash = '';
  return new Request(limpa.toString(), { method: 'GET' });
}

function cacheavelPorTipo(tipo: string): boolean {
  return tipo.includes('text/html') || tipo.includes('application/xml') || tipo.includes('text/xml') || tipo.includes('application/rss+xml');
}

/** Guarda a resposta no edge com a hora em que foi gerada. */
function guardar(cache: Cache, chave: Request, res: Response): Promise<void> {
  const copia = new Response(res.clone().body, res);
  copia.headers.set('Cache-Control', `public, max-age=0, s-maxage=${EDGE_STORE_S}`);
  copia.headers.set(CACHED_AT, String(Date.now()));
  copia.headers.set(CACHED_BUILD, BUILD_ID);
  copia.headers.delete('X-Blog-Cache');
  return cache.put(chave, copia).catch(() => {});
}

export const onRequest = defineMiddleware(async (ctx, next) => {
  const { pathname } = ctx.url;
  const cache = (globalThis as { caches?: { default: Cache } }).caches?.default;
  const runtime = (ctx.locals as { runtime?: { ctx?: { waitUntil(p: Promise<unknown>): void } } }).runtime;
  if (pathname.startsWith('/img/') && ctx.request.method === 'GET') {
    return proxyImagem(ctx.request, pathname);
  }
  // com trailingSlash 'always' o Astro redireciona /api/cache-purge → /api/cache-purge/ antes do middleware; aceitar os dois
  if (pathname.replace(/\/$/, '') === '/api/cache-purge') {
    const alvo = ctx.url.searchParams.get('url') || '';
    const key = ctx.url.searchParams.get('key') || '';
    const esperada = (import.meta.env.INDEXNOW_KEY as string | undefined) || '';
    if (!esperada || key !== esperada) return new Response('forbidden', { status: 403 });
    if (!cache || !alvo.startsWith('/')) return new Response('bad request', { status: 400 });
    const ok = await cache.delete(chaveDeCache(new URL(alvo, ctx.url.origin)));
    return new Response(JSON.stringify({ purged: ok, url: alvo }), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
  }
  // Pré-visualização de rascunho: nunca lê nem grava o cache (a chave ignora a query, então um
  // preview gravado apareceria na URL pública). Vale para 200 e 404 e para qualquer valor.
  if (ctx.url.searchParams.has('preview')) {
    const res = await next();
    const r = new Response(res.body, res);
    applyPreviewHeaders(r.headers);
    return r;
  }
  // Rotas de API nunca entram no cache.
  if (pathname.startsWith('/api/')) return next();
  const cacheavel = ctx.request.method === 'GET' && cache;
  const chave = cacheavel ? chaveDeCache(ctx.url) : null;
  const freshS = pathname === '/rss.xml' ? FRESH_S_FEED : FRESH_S_HTML;
  const emSegundoPlano = (p: Promise<unknown>) => {
    if (runtime?.ctx?.waitUntil) runtime.ctx.waitUntil(p);
  };
  if (chave) {
    const achado = await cache.match(chave);
    // Cópia de outro build: descarta e renderiza agora (o HTML novo aponta para os assets novos).
    const hit = achado && achado.headers.get(CACHED_BUILD) === BUILD_ID ? achado : null;
    if (hit) {
      const geradoEm = Number(hit.headers.get(CACHED_AT) || 0);
      const idade = geradoEm ? Math.max(0, Math.round((Date.now() - geradoEm) / 1000)) : 0;
      const velho = !geradoEm || idade > freshS;
      const r = new Response(hit.body, hit);
      r.headers.delete(CACHED_AT);
      r.headers.delete(CACHED_BUILD);
      r.headers.set('Cache-Control', 'public, max-age=0');
      r.headers.set('Age', String(idade));
      r.headers.set('X-Blog-Cache', velho ? 'STALE' : 'HIT');
      if (velho && runtime?.ctx?.waitUntil) {
        // Renderiza de novo sem segurar o leitor. Só regrava se vier 200 do tipo certo.
        emSegundoPlano((async () => {
          const novo = await next();
          if (novo.status === 200 && cacheavelPorTipo(novo.headers.get('content-type') || '')) await guardar(cache, chave, novo);
          // Post despublicado, excluído ou com endereço novo (404/301): a cópia velha sai do cache.
          else if (novo.status !== 200 && novo.status < 500) await cache.delete(chave);
        })().catch(() => {}));
      }
      return r;
    }
  }
  const res = await next();
  const tipo = res.headers.get('content-type') || '';
  if (!cacheavelPorTipo(tipo)) return res;
  if (res.status !== 200) {
    res.headers.set('Cache-Control', 'no-store, max-age=0, must-revalidate');
    return res;
  }
  if (chave) {
    const put = guardar(cache, chave, res);
    if (runtime?.ctx?.waitUntil) runtime.ctx.waitUntil(put); else await put;
  }
  res.headers.set('Cache-Control', 'public, max-age=0');
  res.headers.set('X-Blog-Cache', 'MISS');
  return res;
});
