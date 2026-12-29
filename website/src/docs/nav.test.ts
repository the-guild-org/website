import { describe, expect, it } from 'vitest';
import { collapseNavTree, type DocsNavNode } from './nav';

const page = (href: string, title = href): DocsNavNode => ({ href, title, type: 'page' });

const tree: DocsNavNode[] = [
  page('/docs/introduction'),
  {
    type: 'folder',
    title: 'API Reference',
    href: '/docs/api',
    children: [
      {
        type: 'folder',
        title: '@graphql-tools/utils',
        children: [
          {
            type: 'folder',
            title: '@graphql-tools/utils',
            href: '/docs/api/utils/src',
            children: [page('/docs/api/utils/src/functions/addtypes')],
          },
        ],
      },
      {
        type: 'folder',
        title: '@graphql-tools/merge',
        children: [page('/docs/api/merge/src/functions/mergetypedefs')],
      },
    ],
  },
];

describe('collapseNavTree', () => {
  it('leaves the tree alone without prefixes', () => {
    expect(collapseNavTree(tree, '/docs/introduction')).toBe(tree);
  });

  it('turns the whole reference into one link outside it', () => {
    expect(collapseNavTree(tree, '/docs/introduction', ['/docs/api'])).toEqual([
      page('/docs/introduction'),
      page('/docs/api', 'API Reference'),
    ]);
  });

  it('keeps the branch of the current page and links the others', () => {
    const [, api] = collapseNavTree(tree, '/docs/api/utils/src/functions/addtypes', ['/docs/api']);
    expect(api).toMatchObject({
      type: 'folder',
      children: [
        { type: 'folder', title: '@graphql-tools/utils' },
        page('/docs/api/merge/src/functions/mergetypedefs', '@graphql-tools/merge'),
      ],
    });
  });

  it('links a folder without its own page to its first page', () => {
    const [, api] = collapseNavTree(tree, '/docs/api', ['/docs/api']);
    expect(api).toMatchObject({
      children: [
        page('/docs/api/utils/src', '@graphql-tools/utils'),
        page('/docs/api/merge/src/functions/mergetypedefs', '@graphql-tools/merge'),
      ],
    });
  });
});
