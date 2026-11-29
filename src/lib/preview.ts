// Pré-visualização de rascunho (aprovada pelo Vitor em 29/11/2026, opção c, só admin).
// O painel gera um token aleatório de 43 caracteres (função create_post_preview_token, migration
// 20261130090000 do painel) e abre /{categoria}/{slug}/?preview=TOKEN. O blog valida com a função
// get_preview_post (chave anon), que só devolve o post se o token vale para ESTE post, nesta
// categoria e neste slug, sem estar vencido nem revogado.

/** Formato do token (base64url de 32 bytes). Fora disso nem vai ao banco. */
export const PREVIEW_TOKEN = /^[A-Za-z0-9_-]{43}$/;

export function isPreviewToken(value: string | null | undefined): value is string {
  return typeof value === 'string' && PREVIEW_TOKEN.test(value);
}

/**
 * Cabeçalhos de qualquer resposta com ?preview= (200 ou 404): nunca vai para cache (nem da borda
 * nem do navegador), nunca é indexada e o token não vaza no Referer de links e recursos.
 */
export function applyPreviewHeaders(headers: Headers): Headers {
  headers.set('Cache-Control', 'private, no-store, max-age=0');
  headers.set('X-Robots-Tag', 'noindex, nofollow');
  headers.set('Referrer-Policy', 'no-referrer');
  headers.delete('X-Blog-Cache');
  return headers;
}

export type PreviewRpc = (token: string, categorySlug: string, postSlug: string) => Promise<Record<string, unknown> | null>;

/** Post do preview, ou null (token com formato inválido nem chama o banco; erro vira null = 404). */
export async function loadPreviewPost(
  token: string | null | undefined,
  categorySlug: string,
  postSlug: string,
  rpc: PreviewRpc,
): Promise<Record<string, unknown> | null> {
  if (!isPreviewToken(token)) return null;
  try {
    return await rpc(token, categorySlug, postSlug);
  } catch {
    return null;
  }
}
