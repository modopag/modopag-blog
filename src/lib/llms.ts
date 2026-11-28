// llms.txt gerado dos posts publicados, no formato de llmstxt.org (29/11/2026):
// H1, resumo em citação, seções H2 com "- [título](url): descrição".
// Sem taxas nem números fixos: o arquivo antigo trazia taxas "(2025)" que envelheceram.
// Se um dia entrarem taxas, devem vir da mesma fonte do site, nunca escritas aqui.

export interface LlmsCategory { id: string; name: string; slug: string; description?: string | null }
export interface LlmsPost { title: string; slug: string; description?: string | null; category_id: string | null }

const SITE = 'https://blog.modopag.com.br';

/** Uma linha: sem quebras, sem colchetes que quebrem o link Markdown. */
function oneLine(text: string | null | undefined): string {
  return (text ?? '').replace(/\s+/g, ' ').trim();
}
function linkText(text: string): string {
  return oneLine(text).replace(/[[\]]/g, '');
}

export function buildLlmsTxt(categories: LlmsCategory[], posts: LlmsPost[], site = SITE): string {
  const lines: string[] = [
    '# Blog modoPAG',
    '',
    '> Blog educacional em português do Brasil sobre maquininhas de cartão, Pix, meios de pagamento e gestão para MEIs, autônomos e pequenos negócios. Os artigos e as ferramentas gratuitas (calculadoras e geradores) são da modoPAG, fintech brasileira de maquininhas de cartão.',
    '',
    'Conteúdo escrito pela equipe modoPAG e por Vitor, fundador da modoPAG e criador do canal "Máquina de Cartão Boa" no YouTube. Taxas e condições comerciais mudam: confira sempre o valor atual em https://modopag.com.br antes de citar.',
    '',
  ];
  const byCategory = new Map<string, LlmsPost[]>();
  for (const post of posts) {
    if (!post.category_id || !post.slug || !oneLine(post.title)) continue;
    const list = byCategory.get(post.category_id) ?? [];
    list.push(post);
    byCategory.set(post.category_id, list);
  }
  for (const category of categories) {
    const list = byCategory.get(category.id);
    if (!list?.length) continue;
    lines.push(`## ${oneLine(category.name)}`, '');
    if (oneLine(category.description)) lines.push(oneLine(category.description), '');
    for (const post of list) {
      const url = `${site}/${category.slug}/${post.slug}/`;
      const description = oneLine(post.description);
      lines.push(`- [${linkText(post.title)}](${url})${description ? `: ${description}` : ''}`);
    }
    lines.push('');
  }
  lines.push(
    '## Optional',
    '',
    '- [Site da modoPAG](https://modopag.com.br): maquininhas, taxas e condições atuais',
    `- [Mapa do site](${site}/sitemap.xml): todas as URLs do blog`,
    '- [Canal Máquina de Cartão Boa](https://www.youtube.com/@MaquinadeCartaoBoa): análises em vídeo de maquininhas de cartão',
    '',
  );
  return lines.join('\n');
}
