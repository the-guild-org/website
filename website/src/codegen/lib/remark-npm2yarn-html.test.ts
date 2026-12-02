import { describe, expect, test } from 'vitest';
import { remarkNpm2YarnHtml } from './remark-npm2yarn-html';
import { renderMarkdown } from './render-markdown';

describe('remarkNpm2YarnHtml', () => {
  test('converts npm2yarn code blocks into package manager tab markup', () => {
    const tree = {
      type: 'root',
      children: [{ type: 'code', lang: 'sh', meta: 'npm2yarn', value: 'npm install -D x' }],
    };

    remarkNpm2YarnHtml()(tree);

    const codes = tree.children.filter(node => node.type === 'code');
    expect(codes.map(node => node.value)).toEqual([
      'npm install -D x',
      'yarn add --dev x',
      'pnpm add -D x',
      'bun add --dev x',
    ]);
    expect(codes.every(node => node.meta === null)).toBe(true);
    const panels = tree.children
      .map(node => ('value' in node ? node.value : ''))
      .filter(value => value.startsWith('<section'));
    expect(panels).toEqual([
      '<section class="tab-panel" role="tabpanel">',
      '<section class="tab-panel" role="tabpanel" hidden>',
      '<section class="tab-panel" role="tabpanel" hidden>',
      '<section class="tab-panel" role="tabpanel" hidden>',
    ]);
  });

  test('keeps other meta on each converted code node', () => {
    const tree = {
      type: 'root',
      children: [
        { type: 'code', lang: 'sh', meta: 'npm2yarn title="Install"', value: 'npm install x' },
      ],
    };

    remarkNpm2YarnHtml()(tree);

    const codes = tree.children.filter(node => node.type === 'code');
    expect(codes).toHaveLength(4);
    expect(codes.map(node => node.meta)).toEqual(Array(4).fill('title="Install"'));
  });

  test('converts npm2yarn code blocks nested in list items and blockquotes', () => {
    const fence = { type: 'code', lang: 'sh', meta: 'npm2yarn', value: 'npm install x' };
    const listItem = { type: 'listItem', children: [{ ...fence }] };
    const blockquote = { type: 'blockquote', children: [{ ...fence }] };
    const tree = {
      type: 'root',
      children: [{ type: 'list', children: [listItem] }, blockquote],
    };

    remarkNpm2YarnHtml()(tree);

    for (const parent of [listItem, blockquote]) {
      const codes = parent.children.filter(node => node.type === 'code');
      expect(codes.map(node => node.value)).toEqual([
        'npm install x',
        'yarn add x',
        'pnpm add x',
        'bun add x',
      ]);
    }
  });

  test('leaves regular code blocks untouched', () => {
    const tree = {
      type: 'root',
      children: [{ type: 'code', lang: 'sh', meta: 'title="x"', value: 'npm install x' }],
    };

    remarkNpm2YarnHtml()(tree);

    expect(tree.children).toEqual([
      { type: 'code', lang: 'sh', meta: 'title="x"', value: 'npm install x' },
    ]);
  });

  test('renderMarkdown renders highlighted tabs', async () => {
    const html = await renderMarkdown('```sh npm2yarn\nnpm install -D x\n```');

    expect(html).toContain('data-package-manager-tabs');
    expect(html).toContain('aria-label="Package manager"');
    expect(html.match(/<pre class="astro-code/g)).toHaveLength(4);
  });
});
