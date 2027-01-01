import { describe, expect, it } from 'vitest';
import { createMarkdownProcessor } from '@astrojs/markdown-remark';
import { rehypeCompactShikiTokens, tokenClassName } from './compact-shiki-tokens';

const shikiConfig = {
  defaultColor: false as const,
  themes: { dark: 'github-dark', light: 'github-light' } as const,
};
const sample =
  '```ts\nexport type Maybe<T> = T | null;\nexport type InputMaybe<T> = Maybe<T>;\n```\n';

async function render(compact: boolean, unwrapLines = false) {
  const processor = await createMarkdownProcessor({
    syntaxHighlight: 'shiki',
    shikiConfig,
    rehypePlugins: compact ? [[rehypeCompactShikiTokens, { unwrapLines }]] : [],
  });
  return (await processor.render(sample)).code;
}

const text = (html: string) =>
  html
    .replace(/<style>[^<]*<\/style>/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&#x3C;/g, '<');

describe('rehypeCompactShikiTokens', () => {
  it('keeps the code text and moves every token style into a class', async () => {
    const before = await render(false);
    const after = await render(true);
    expect(text(after)).toBe(text(before));
    expect(after).not.toMatch(/<span style=/);
    expect(after.length).toBeLessThan(before.length * 0.7);
  });

  it('defines each class it uses, with the original style', async () => {
    const after = await render(true);
    const used = new Set([...after.matchAll(/class="(k[0-9a-f]{6})"/g)].map(m => m[1]));
    expect(used.size).toBeGreaterThan(1);
    for (const className of used) {
      const rule = after.match(new RegExp(`\\.${className}\\{([^}]*)\\}`));
      expect(rule?.[1]).toMatch(/--shiki-dark:#[0-9A-Fa-f]+;--shiki-light:#[0-9A-Fa-f]+/);
      expect(tokenClassName(rule![1]!)).toBe(className);
    }
  });

  it('merges adjacent tokens of the same colour', async () => {
    const before = await render(false);
    const after = await render(true);
    const spans = (html: string) => (html.match(/<span/g) ?? []).length;
    expect(spans(after)).toBeLessThan(spans(before));
  });

  it('leaves default-colour text unwrapped, to inherit the colour from <pre>', async () => {
    const after = await render(true);
    const defaults = after.match(
      /<pre[^>]*style="--shiki-dark:(#[0-9a-f]+);--shiki-light:(#[0-9a-f]+)/i,
    )!;
    const defaultRule = `--shiki-dark:${defaults[1]!.toUpperCase()};--shiki-light:${defaults[2]!.toUpperCase()}`;
    expect(after).not.toContain(`{${defaultRule}}`);
    expect(after).toContain('<span class="line">');
  });

  it('drops the line wrappers only when asked, keeping the text', async () => {
    const before = await render(false);
    const after = await render(true, true);
    expect(after).not.toContain('class="line"');
    expect(text(after)).toBe(text(before));
  });
});
