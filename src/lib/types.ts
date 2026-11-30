export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  emoji: string | null;
  color: string | null;
  created_at: string;
}

export interface Post {
  id: string;
  title: string;
  slug: string;
  description: string | null;
  content: string;
  category_id: string;
  category?: Category;
  featured_image: string | null;
  featured_image_alt: string | null;
  meta_title: string | null;
  meta_description: string | null;
  type: 'gratuito' | 'guia' | 'artigo';
  featured: boolean;
  published: boolean;
  views: number;
  reading_time: number | null;
  published_at: string | null;
  created_at: string;
  updated_at: string;
  // GEO: TL;DR summary for LLM citation
  tldr: string | null;
  // Calculator/tool fields
  calculator_enabled: boolean | null;
  calculator_title: string | null;
  calculator_description: string | null;
  calculator_code: string | null;
  calculator_position: 'top' | 'middle' | 'bottom' | null;
}

export interface PostFaq {
  id: string;
  post_id: string;
  question: string;
  answer: string;
  order: number;
  created_at: string;
}

export interface GetPostsOptions {
  limit?: number;
  offset?: number;
  categorySlug?: string;
  featured?: boolean;
  published?: boolean;
  excludeId?: string;
}

export interface TableOfContentsItem {
  id: string;
  text: string;
  level: number;
}

export interface BreadcrumbItem {
  label: string;
  href?: string;
}

/**
 * Comentário como o blog (anon) pode ler. Desde 05/05/2026 o anon só tem SELECT nestas colunas
 * (migration 20260505154218 do painel); e-mail, IP, user-agent e dados de aprovação são fechados.
 * Pedir qualquer outra coluna faz a consulta inteira falhar com 42501.
 */
export interface Comment {
  id: string;
  post_id: string;
  parent_id: string | null;
  author_name: string;
  content: string;
  status: 'pending' | 'approved' | 'rejected' | 'spam';
  created_at: string;
  updated_at: string | null;
  replies?: Comment[];
}

export interface CreateCommentInput {
  post_id: string;
  parent_id?: string | null;
  author_name: string;
  author_email: string;
  content: string;
  user_agent?: string;
}
