import type { APIRoute } from 'astro';
import { getCategories, getPostsForLlms } from '@/lib/database';
import { buildLlmsTxt } from '@/lib/llms';

// Gerado a cada requisição a partir dos posts publicados (substitui o public/llms.txt estático).
export const GET: APIRoute = async () => {
  const [categories, posts] = await Promise.all([getCategories(), getPostsForLlms()]);
  return new Response(buildLlmsTxt(categories, posts), {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=0, s-maxage=3600',
    },
  });
};
