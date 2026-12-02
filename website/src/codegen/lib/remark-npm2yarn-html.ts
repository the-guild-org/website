import convert from 'npm-to-yarn';

interface MarkdownNode {
  type: string;
  value?: string;
  lang?: string | null;
  meta?: string | null;
  children?: MarkdownNode[];
}

const packageManagers = ['npm', 'yarn', 'pnpm', 'bun'] as const;

/**
 * Replaces each code fence flagged `npm2yarn` with package manager tabs, using the same markup
 * as PackageManagerTabs.astro so its page script makes them work. The tab chrome is raw `html`
 * nodes around one `code` node per manager, so Shiki still highlights the code.
 *
 * ```sh npm2yarn` + `npm i -D x` → tab group with `npm i -D x`, `yarn add --dev x`, ...
 */
export function remarkNpm2YarnHtml(): (tree: MarkdownNode) => void {
  return (tree): void => {
    const transformChildren = ({ parent }: { parent: MarkdownNode }): void => {
      if (!parent.children) {
        return;
      }

      parent.children = parent.children.flatMap((node): MarkdownNode[] => {
        if (node.type !== 'code' || !/(?:^|\s)npm2yarn(?:\s|$)/.test(node.meta || '')) {
          transformChildren({ parent: node });
          return [node];
        }

        const meta = (node.meta || '').replace(/(?:^|\s)npm2yarn(?=\s|$)/, ' ').trim() || null;
        const tabs = packageManagers
          .map((manager, index): string => {
            const selected = index === 0;
            return `<button type="button" role="tab" data-package-manager="${manager}" aria-selected="${selected}" tabindex="${selected ? 0 : -1}">${manager}</button>`;
          })
          .join('');

        return [
          {
            type: 'html',
            value: `<div class="tab-group" data-package-manager-tabs><div class="tab-group-list" role="tablist" aria-label="Package manager">${tabs}</div><div class="package-manager-tab-panels">`,
          },
          ...packageManagers.flatMap((manager, index): MarkdownNode[] => [
            {
              type: 'html',
              value: `<section class="tab-panel" role="tabpanel"${index === 0 ? '' : ' hidden'}>`,
            },
            {
              ...node,
              lang: node.lang || 'sh',
              meta,
              value: convert(node.value || '', manager),
            },
            { type: 'html', value: '</section>' },
          ]),
          { type: 'html', value: '</div></div>' },
        ];
      });
    };

    transformChildren({ parent: tree });
  };
}
