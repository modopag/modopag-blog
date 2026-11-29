import type { APIRoute } from 'astro';

// /rss.xml do blog: serve o feed gerado pela edge function `rss` do painel (mesma allowlist de
// conteúdo do blog). O middleware guarda a resposta no cache do edge com TTL curto e o purge ao
// publicar inclui esta URL. Se a função falhar, devolve 502 sem cache (nunca um feed vazio em cache).
const RSS_FUNCTION_URL = 'https://acxelejbtjjkttfwrdbi.supabase.co/functions/v1/rss';

export const GET: APIRoute = async () => {
  try {
    const upstream = await fetch(RSS_FUNCTION_URL, { headers: { Accept: 'application/rss+xml' } });
    const body = await upstream.text();
    if (!upstream.ok || !body.includes('<rss')) {
      return new Response('Feed indisponível', { status: 502, headers: { 'Cache-Control': 'no-store' } });
    }
    return new Response(body, {
      status: 200,
      headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' },
    });
  } catch {
    return new Response('Feed indisponível', { status: 502, headers: { 'Cache-Control': 'no-store' } });
  }
};
