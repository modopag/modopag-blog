import type { APIRoute } from 'astro';
import { getCategories, getPostsForLlms } from '@/lib/database';
import { buildLlmsTxt, LLMS_CACHE_CONTROL } from '@/lib/llms';

// Gerado dos posts publicados (substitui o public/llms.txt estático). Rota de Worker não passa
// pelo cache da CDN e o middleware só guarda HTML/XML: o cache de 1 h no edge é feito aqui,
// com a Cache API, para o banco não ser consultado a cada acesso de robô.
export const GET: APIRoute = async ({ request, locals }) => {
  const cache = (globalThis as { caches?: { default: Cache } }).caches?.default;
  const key = new Request(new URL('/llms.txt', request.url).toString(), { method: 'GET' });
  if (cache) {
    const hit = await cache.match(key);
    if (hit) return hit;
  }
  const [categories, posts] = await Promise.all([getCategories(), getPostsForLlms()]);
  const response = new Response(buildLlmsTxt(categories, posts), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': LLMS_CACHE_CONTROL },
  });
  // Lista vazia (erro no banco) não vai para o cache: a próxima requisição tenta de novo.
  if (cache && posts.length) {
    const put = cache.put(key, response.clone()).catch(() => {});
    const runtime = (locals as { runtime?: { ctx?: { waitUntil(p: Promise<unknown>): void } } }).runtime;
    if (runtime?.ctx) runtime.ctx.waitUntil(put); else await put;
  }
  return response;
};
