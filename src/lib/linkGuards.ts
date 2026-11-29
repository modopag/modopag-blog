// Links que nenhum script do blog deve interceptar (29/11/2026). O download das ferramentas usa
// <a download href="blob:..."> ou data:; o ExitModal tratava blob:/data: como link externo
// (hostname vazio) e cancelava o clique, e o "instant click" do BaseLayout navegava para o blob:
// no mousedown em vez de baixar. data-astro-reload é o opt-out padrão do Astro.

export interface LinkLike {
  hasAttribute(name: string): boolean;
  getAttribute(name: string): string | null;
}

export function isPassThroughLink(link: LinkLike): boolean {
  if (link.hasAttribute('download') || link.hasAttribute('data-astro-reload')) return true;
  const href = (link.getAttribute('href') ?? '').trim();
  return /^(blob|data):/i.test(href);
}
