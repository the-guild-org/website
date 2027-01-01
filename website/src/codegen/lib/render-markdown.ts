/**
 * Renders plain markdown strings (npm readmes, generated config reference)
 * to HTML at build time with Astro's markdown pipeline. Kept separate from
 * the content pipeline: readmes are arbitrary third-party markdown, so they
 * get the default renderer rather than the strict docs one.
 */
import { createMarkdownProcessor } from '@astrojs/markdown-remark';
import { rehypeCompactShikiTokens } from '../../lib/compact-shiki-tokens';

const processorPromise = createMarkdownProcessor({
  syntaxHighlight: 'shiki',
  // Colors are emitted as --shiki-light / --shiki-dark only; PluginHeader.astro picks one per theme.
  shikiConfig: { defaultColor: false, themes: { dark: 'github-dark', light: 'github-light' } },
  // The config references carry long generated samples; keep their HTML small.
  // No line styling applies here (the docs CodeBlock is not used), so the
  // per-line wrappers go too.
  rehypePlugins: [[rehypeCompactShikiTokens, { unwrapLines: true }]],
});

export async function renderMarkdown(markdown: string): Promise<string> {
  const processor = await processorPromise;
  const result = await processor.render(markdown);
  return result.code;
}
