import { supabase } from './supabase';
import { toProxyImageUrl } from './images';
import type { Category, Post, PostFaq, GetPostsOptions, Comment, CreateCommentInput } from './types';
import { loadPreviewPost } from './preview';

/**
 * Map database field names to TypeScript interface names
 * Handles: image_url -> featured_image, image_alt -> featured_image_alt
 * Also converts Supabase image URLs to proxy URLs (/img/...)
 */
function mapPostFields(post: Record<string, unknown>): Post {
  const imageUrl = (post.image_url ?? post.featured_image ?? null) as string | null;

  return {
    ...post,
    featured_image: toProxyImageUrl(imageUrl),
    featured_image_alt: post.image_alt ?? post.featured_image_alt ?? null,
  } as Post;
}

/**
 * Fetch all categories
 */
export async function getCategories(): Promise<Category[]> {
  const { data, error } = await supabase
    .from('categories')
    .select('*')
    .order('name', { ascending: true });

  if (error) {
    console.error('Error fetching categories:', error);
    return [];
  }

  return data || [];
}

/**
 * Fetch a single category by slug
 */
export async function getCategoryBySlug(slug: string): Promise<Category | null> {
  const { data, error } = await supabase
    .from('categories')
    .select('*')
    .eq('slug', slug)
    .single();

  if (error) {
    console.error('Error fetching category:', error);
    return null;
  }

  return data;
}

/**
 * Fetch posts with optional filters
 */
export async function getPosts(options: GetPostsOptions = {}): Promise<Post[]> {
  const {
    limit = 20,
    offset = 0,
    categorySlug,
    featured,
    published = true,
    excludeId,
  } = options;

  let query = supabase
    .from('posts')
    .select(`
      *,
      category:categories(*)
    `)
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1);

  if (published) {
    query = query.eq('published', true);
  }

  if (featured !== undefined) {
    query = query.eq('featured', featured);
  }

  if (categorySlug) {
    // First get the category ID
    const { data: category } = await supabase
      .from('categories')
      .select('id')
      .eq('slug', categorySlug)
      .single();

    if (category) {
      query = query.eq('category_id', category.id);
    } else {
      return [];
    }
  }

  if (excludeId) {
    query = query.neq('id', excludeId);
  }

  const { data, error } = await query;

  if (error) {
    console.error('Error fetching posts:', error);
    return [];
  }

  return (data || []).map(mapPostFields);
}

/**
 * Fetch a single post by category and post slug
 */
export async function getPostBySlug(
  categorySlug: string,
  postSlug: string
): Promise<Post | null> {
  // First get the category
  const category = await getCategoryBySlug(categorySlug);
  if (!category) {
    return null;
  }

  const { data, error } = await supabase
    .from('posts')
    .select(`
      *,
      category:categories(*)
    `)
    .eq('slug', postSlug)
    .eq('category_id', category.id)
    .eq('published', true)
    .single();

  if (error) {
    console.error('Error fetching post:', error);
    return null;
  }

  return data ? mapPostFields(data) : null;
}

/**
 * Rascunho para a pré-visualização (?preview=TOKEN). A função get_preview_post (security definer)
 * só devolve o post se o token vale para ele, nesta categoria e neste slug; senão null (404).
 * Devolve também as FAQs, que a RLS esconde do anon em post não publicado.
 */
export async function getPreviewPost(
  token: string | null,
  categorySlug: string,
  postSlug: string,
): Promise<{ post: Post; faqs: PostFaq[] } | null> {
  const raw = await loadPreviewPost(token, categorySlug, postSlug, async (t, c, s) => {
    const { data, error } = await supabase.rpc('get_preview_post', { p_token: t, p_category: c, p_slug: s });
    if (error) throw error;
    return (data as Record<string, unknown> | null) ?? null;
  });
  if (!raw) return null;
  const { faqs: rawFaqs, ...rest } = raw;
  const faqs = (Array.isArray(rawFaqs) ? rawFaqs : []) as PostFaq[];
  return { post: mapPostFields(rest), faqs };
}

/**
 * Posts publicados para o llms.txt: só os campos do índice, mais recentes primeiro.
 */
export async function getPostsForLlms(): Promise<Array<{ title: string; slug: string; description: string | null; category_id: string | null }>> {
  const { data, error } = await supabase
    .from('posts')
    .select('title, slug, description, category_id')
    .eq('published', true)
    .order('created_at', { ascending: false })
    .limit(1000);
  if (error) {
    console.error('Error fetching posts for llms.txt:', error);
    return [];
  }
  return data ?? [];
}

/**
 * Destino do 301 de um post que mudou de endereço (tabela post_redirects, gravada pelo painel).
 * Erro (ex.: tabela ainda não criada) vira null: a página segue o 404 normal.
 */
export async function getRedirectTarget(oldPath: string): Promise<string | null> {
  const { data, error } = await supabase
    .from('post_redirects')
    .select('new_path')
    .eq('old_path', oldPath)
    .maybeSingle();
  if (error) return null;
  return (data as { new_path?: string } | null)?.new_path ?? null;
}

/**
 * Fetch FAQs for a specific post
 */
export async function getFaqsByPostId(postId: string): Promise<PostFaq[]> {
  const { data, error } = await supabase
    .from('post_faqs')
    .select('*')
    .eq('post_id', postId);

  if (error) {
    console.error('Error fetching FAQs:', error);
    return [];
  }

  return data || [];
}

/**
 * Increment view count for a post (fire and forget)
 */
export function incrementViews(postId: string): void {
  // A função no banco chama-se record_post_view(p_post_id uuid). O nome antigo
  // (increment_post_views/post_id) não existe e devolvia 404 em toda pageview,
  // o que mantinha posts.views travado em 0 pra todos os posts.
  // Fire and forget - silently fail if RPC doesn't exist
  supabase.rpc('record_post_view', { p_post_id: postId }).then(() => {
    // Success - do nothing
  });
}

/**
 * Get related posts based on category
 */
export async function getRelatedPosts(
  categoryId: string,
  currentPostId: string,
  limit = 3
): Promise<Post[]> {
  const { data, error } = await supabase
    .from('posts')
    .select(`
      *,
      category:categories(*)
    `)
    .eq('category_id', categoryId)
    .eq('published', true)
    .neq('id', currentPostId)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) {
    console.error('Error fetching related posts:', error);
    return [];
  }

  return (data || []).map(mapPostFields);
}

/**
 * Get all published posts for sitemap generation
 */
export async function getAllPostsForSitemap(): Promise<
  Pick<Post, 'slug' | 'updated_at' | 'featured' | 'category'>[]
> {
  const { data, error } = await supabase
    .from('posts')
    .select(`
      slug,
      updated_at,
      featured,
      category:categories(slug)
    `)
    .eq('published', true)
    .is('deleted_at', null)
    .order('updated_at', { ascending: false });

  if (error) {
    console.error('Error fetching posts for sitemap:', error);
    return [];
  }

  return data || [];
}

/**
 * Get approved comments for a post (with nested replies)
 */
// Colunas que o anon pode ler em comments (grant por coluna desde 05/05/2026). select('*') falha
// com 42501 e, até 30/11/2026, fazia todo post mostrar "Nenhum comentário ainda".
const COMMENT_PUBLIC_COLUMNS = 'id, post_id, parent_id, author_name, content, status, created_at, updated_at';

/** Log de erro de consulta sem dado pessoal: só a função, o post e o código/mensagem do PostgREST. */
function logQueryError(where: string, postId: string, error: { code?: string; message?: string }): void {
  console.error(`[comments] ${where} falhou`, { post_id: postId, code: error.code ?? null, message: error.message ?? null });
}

export async function getCommentsByPostId(postId: string): Promise<Comment[]> {
  const { data, error } = await supabase
    .from('comments')
    .select(COMMENT_PUBLIC_COLUMNS)
    .eq('post_id', postId)
    .eq('status', 'approved')
    .order('created_at', { ascending: true });

  if (error) {
    logQueryError('getCommentsByPostId', postId, error);
    return [];
  }

  // Organize into threaded structure
  const comments = data || [];
  const topLevel: Comment[] = [];
  const byId: Record<string, Comment> = {};

  // First pass: index by id
  for (const comment of comments) {
    byId[comment.id] = { ...comment, replies: [] };
  }

  // Second pass: build tree
  for (const comment of comments) {
    if (comment.parent_id && byId[comment.parent_id]) {
      byId[comment.parent_id].replies!.push(byId[comment.id]);
    } else {
      topLevel.push(byId[comment.id]);
    }
  }

  return topLevel;
}

/**
 * Get comment count for a post
 */
export async function getCommentCount(postId: string): Promise<number> {
  const { count, error } = await supabase
    .from('comments')
    .select('id', { count: 'exact', head: true })
    .eq('post_id', postId)
    .eq('status', 'approved');

  if (error) {
    logQueryError('getCommentCount', postId, error);
    return 0;
  }

  return count || 0;
}

/**
 * Create a new comment (goes to pending status)
 */
export async function createComment(input: CreateCommentInput): Promise<{ success: boolean; error?: string }> {
  const { data, error } = await supabase
    .from('comments')
    .insert({
      post_id: input.post_id,
      parent_id: input.parent_id || null,
      author_name: input.author_name.trim().slice(0, 100),
      author_email: input.author_email.trim().toLowerCase(),
      content: input.content.trim().slice(0, 2000),
      user_agent: input.user_agent || null,
      status: 'pending',
    });

  if (error) {
    console.error('Error creating comment:', error);
    return { success: false, error: 'Erro ao enviar comentário. Tente novamente.' };
  }

  return { success: true };
}
