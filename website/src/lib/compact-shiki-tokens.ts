/**
 * Shrinks dual-theme Shiki output. Shiki gives every token its own
 * `style="--shiki-dark:#…;--shiki-light:#…"`, which made long generated
 * code samples (the Codegen plugin config references) several times larger
 * than their text: the TypeScript Resolvers page was 5 MB of HTML, past the
 * 2 MB that search crawlers read.
 *
 * This rehype plugin, run after highlighting:
 * - unwraps tokens in the block's own default colour (the <pre> sets it,
 *   and the spans inherit it),
 * - merges adjacent tokens that carry the same style and nothing else,
 * - moves each distinct style into a short class (a hash of the style, so
 *   two renders on one page agree), and
 * - appends one <style> with those classes, and
 * - with `unwrapLines`, drops the per-line <span class="line"> wrappers
 *   (the newlines between them stay), for output no line styling targets.
 *
 * The page CSS keeps reading var(--shiki-light) / var(--shiki-dark), now set
 * by the class instead of the inline style.
 */
import { createHash } from 'node:crypto';

type Text = { type: 'text'; value: string };
type Element = {
  type: 'element';
  tagName: string;
  properties?: Record<string, unknown>;
  children: Node[];
};
type Node = Text | Element | { type: string; children?: Node[] };
type Parent = { children: Node[] };

const isElement = (node: Node): node is Element => node.type === 'element';

/** A token span whose only property is its inline style. */
function styleOnlyToken(node: Node): string | undefined {
  if (!isElement(node) || node.tagName !== 'span') return undefined;
  const keys = Object.keys(node.properties ?? {});
  if (keys.length !== 1 || keys[0] !== 'style') return undefined;
  const style = node.properties?.style;
  if (typeof style !== 'string') return undefined;
  if (!node.children.every(child => child.type === 'text')) return undefined;
  return style;
}

export function tokenClassName(style: string): string {
  return `k${createHash('sha1').update(style).digest('hex').slice(0, 6)}`;
}

/** The --shiki-dark / --shiki-light pair of a style, lower-cased. */
function colours(style: string): string {
  return [...style.matchAll(/--shiki-(dark|light):\s*([^;]+)/g)]
    .map(([, theme, value]) => `${theme}:${value!.trim().toLowerCase()}`)
    .sort()
    .join(';');
}

function compactLine(line: Element, classes: Map<string, string>, defaultColours: string) {
  const merged: Node[] = [];
  // The style of the last node pushed: a class's style, '' for plain text,
  // undefined for anything left as it was.
  let previousStyle: string | undefined;
  for (const child of line.children) {
    let style = styleOnlyToken(child);
    const value =
      style === undefined
        ? undefined
        : (child as Element).children.map(node => (node as Text).value).join('');
    if (style !== undefined && defaultColours && colours(style) === defaultColours) style = '';
    if (child.type === 'text') style = '';
    const text = child.type === 'text' ? (child as Text).value : value;
    const previous = merged.at(-1);
    if (style !== undefined && style === previousStyle && previous) {
      const target = isElement(previous) ? (previous.children[0] as Text) : (previous as Text);
      target.value += text;
      continue;
    }
    if (style === '') {
      merged.push({ type: 'text', value: text! });
    } else if (style !== undefined) {
      const className = tokenClassName(style);
      classes.set(className, style);
      merged.push({
        type: 'element',
        tagName: 'span',
        properties: { className: [className] },
        children: [{ type: 'text', value: text! }],
      });
    } else {
      merged.push(child);
    }
    previousStyle = style;
  }
  line.children = merged;
}

function walkCode(node: Node, tokenClasses: Map<string, string>, defaultColours: string) {
  if (!('children' in node) || !node.children) return;
  for (const child of node.children) {
    if (isElement(child) && child.tagName === 'span') {
      // Shiki's own tree carries `class` as a string; hast proper uses className.
      const { className, class: classAttr } = child.properties ?? {};
      const classes = Array.isArray(className)
        ? className
        : String(classAttr ?? className ?? '').split(' ');
      if (classes.includes('line')) {
        compactLine(child, tokenClasses, defaultColours);
        continue;
      }
    }
    walkCode(child, tokenClasses, defaultColours);
  }
}

/** Replaces each plain `<span class="line">` under a <code> with its children. */
function unwrapLineSpans(code: Element) {
  code.children = code.children.flatMap(child => {
    if (!isElement(child) || child.tagName !== 'span') return [child];
    const { className, class: classAttr, ...rest } = child.properties ?? {};
    const classes = Array.isArray(className)
      ? className
      : String(classAttr ?? className ?? '').split(' ');
    const plain = classes.length === 1 && classes[0] === 'line' && Object.keys(rest).length === 0;
    return plain ? child.children : [child];
  });
}

function walk(node: Node, classes: Map<string, string>, unwrapLines: boolean, defaultColours = '') {
  if (!('children' in node) || !node.children) return;
  for (const child of node.children) {
    if (!isElement(child)) {
      walk(child, classes, unwrapLines, defaultColours);
      continue;
    }
    if (child.tagName === 'code') {
      walkCode(child, classes, defaultColours);
      if (unwrapLines) unwrapLineSpans(child);
      continue;
    }
    const style = child.tagName === 'pre' ? child.properties?.style : undefined;
    walk(child, classes, unwrapLines, typeof style === 'string' ? colours(style) : defaultColours);
  }
}

export function rehypeCompactShikiTokens({ unwrapLines = false }: { unwrapLines?: boolean } = {}) {
  return (tree: Parent) => {
    const classes = new Map<string, string>();
    walk(tree as Node, classes, unwrapLines);
    if (classes.size === 0) return;
    const css = [...classes]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([className, style]) => `.${className}{${style}}`)
      .join('');
    tree.children.push({
      type: 'element',
      tagName: 'style',
      properties: {},
      children: [{ type: 'text', value: css }],
    } as Element);
  };
}
