// 301 de post que mudou de slug ou de categoria (P1, 29/11/2026).
// O painel grava old_path -> new_path na tabela post_redirects (gatilho no banco) quando um post
// PUBLICADO muda de endereço. Aqui, no 404 do post, consultamos a tabela e respondemos 301.

const POST_PATH = /^\/[^/]+\/[^/]+\/$/;

export type RedirectLookup = (oldPath: string) => Promise<string | null>;

/** Caminho do post como o painel grava: /{categoria}/{slug}/ */
export function postPath(categorySlug: string, postSlug: string): string {
  return `/${categorySlug}/${postSlug}/`;
}

/**
 * Destino do 301 para o post pedido, ou null. Só aceita destino no formato de post deste blog
 * (nunca URL externa: sem open redirect) e diferente do pedido. Preserva a query (utm, origem).
 */
export async function resolvePostRedirect(
  categorySlug: string,
  postSlug: string,
  search: string,
  lookup: RedirectLookup,
): Promise<string | null> {
  const from = postPath(categorySlug, postSlug);
  let target: string | null = null;
  try {
    target = await lookup(from);
  } catch {
    return null; // tabela ausente ou erro de rede: segue o 404 normal
  }
  if (!target || !POST_PATH.test(target) || target === from) return null;
  return search && search !== '?' ? `${target}${search.startsWith('?') ? search : `?${search}`}` : target;
}
