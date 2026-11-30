import { defineConfig } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';
import tailwind from '@astrojs/tailwind';
import react from '@astrojs/react';

// Identificador do build: a cópia de HTML guardada no edge só vale para o build que a gerou
// (o HTML aponta para CSS/JS com hash, que somem no deploy seguinte). Ver src/middleware.ts.
const BLOG_BUILD_ID = process.env.WORKERS_CI_COMMIT_SHA?.slice(0, 12) || Date.now().toString(36);

export default defineConfig({
  site: 'https://blog.modopag.com.br',
  base: '/',
  trailingSlash: 'always',
  output: 'server',
  // Cloudflare Pages (SSR em Worker). Sem `functions/` na raiz: o adapter gera
  // _worker.js e o proxy /img/* é rota Astro (src/pages/img/[...path].ts).
  adapter: cloudflare({
    platformProxy: { enabled: true },
  }),
  prefetch: {
    // Prefetch only on hover (reduces network requests)
    defaultStrategy: 'hover',
    prefetchAll: false,
  },
  integrations: [tailwind(), react()],
  build: {
    assets: '_astro',
  },
  vite: {
    define: {
      __BLOG_BUILD_ID__: JSON.stringify(BLOG_BUILD_ID),
    },
    ssr: {
      noExternal: ['@supabase/supabase-js'],
    },
    build: {
      cssMinify: true,
      minify: 'esbuild',
    },
  },
});
