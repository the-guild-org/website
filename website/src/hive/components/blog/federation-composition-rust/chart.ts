/** Shared helpers for the production replay charts (server-side layout + client-side tooltips). */

export const formatMs = (ms: number): string =>
  ms >= 1000
    ? `${(ms / 1000).toFixed(2)} s`
    : ms >= 10
      ? `${ms.toFixed(1)} ms`
      : `${ms.toFixed(2)} ms`;

export const tickLabel = (ms: number): string => (ms >= 1000 ? `${ms / 1000} s` : `${ms} ms`);

/** Powers of ten that enclose all values. */
export function logDomain(values: number[]): [number, number] {
  const lo = 10 ** Math.floor(Math.log10(Math.min(...values)));
  const hi = 10 ** Math.ceil(Math.log10(Math.max(...values)));
  return [lo, hi];
}

export function logTicks([lo, hi]: [number, number]): number[] {
  const ticks: number[] = [];
  for (let e = Math.log10(lo); e <= Math.log10(hi); e++)
    ticks.push(Number((10 ** e).toPrecision(1)));
  return ticks;
}

export function logScale([lo, hi]: [number, number], [from, to]: [number, number]) {
  const a = Math.log10(lo);
  const b = Math.log10(hi);
  return (v: number) => from + ((Math.log10(v) - a) / (b - a)) * (to - from);
}

export const round = (n: number) => Math.round(n * 10) / 10;

/** Path of a bar with rounded top corners. */
export function barPath(x: number, y: number, w: number, bottom: number, r = 3): string {
  const h = bottom - y;
  const rr = Math.min(r, h, w / 2);
  return `M${round(x)},${round(bottom)}V${round(y + rr)}q0,-${rr} ${rr},-${rr}h${round(w - 2 * rr)}q${rr},0 ${rr},${rr}V${round(bottom)}Z`;
}

export interface TooltipContent {
  /** Small muted line above the title, e.g. "Benchmark fixture". */
  kicker?: string;
  title: string;
  /** Highlighted value on the right of the header, e.g. "40.9× faster". */
  badge?: string;
  rows: { label: string; value: string; color?: string }[];
}

/** Tooltip markup: header (kicker, title, badge), divider, then label/value rows. */
export function tooltipHtml({ kicker, title, badge, rows }: TooltipContent): string {
  const header = `<div class="tt-header"><div>${kicker ? `<div class="tt-kicker">${kicker}</div>` : ''}<div class="tt-title">${title}</div></div>${badge ? `<div class="tt-badge">${badge}</div>` : ''}</div>`;
  const body = rows
    .map(
      r =>
        `<dt>${r.color ? `<i style="background:${r.color}"></i>` : ''}${r.label}</dt><dd>${r.value}</dd>`,
    )
    .join('');
  return `${header}<dl class="tt-rows">${body}</dl>`;
}

/**
 * Client side: shows `html` in the chart's tooltip element, next to the pointer, kept inside the
 * chart container.
 */
export function showTooltip(
  container: HTMLElement,
  event: { clientX: number; clientY: number },
  html: string,
) {
  const tip = container.querySelector<HTMLElement>('[data-tooltip]');
  if (!tip) return;
  tip.innerHTML = html;
  tip.hidden = false;
  const box = container.getBoundingClientRect();
  const x = event.clientX - box.left;
  const y = event.clientY - box.top;
  const left = Math.max(0, Math.min(x + 14, box.width - tip.offsetWidth));
  const top = y + 14 + tip.offsetHeight > box.height ? y - tip.offsetHeight - 10 : y + 14;
  tip.style.left = `${left}px`;
  // `scrollTop` is non-zero when the container itself scrolls (the fullscreen chart on small screens).
  tip.style.top = `${Math.max(0, top) + container.scrollTop}px`;
}

export function hideTooltip(container: HTMLElement) {
  const tip = container.querySelector<HTMLElement>('[data-tooltip]');
  if (tip) tip.hidden = true;
}
