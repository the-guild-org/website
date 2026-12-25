import { describe, expect, it } from 'vitest';
import { articleDateModified, CONTENT_LINE } from './git-dates';

describe('articleDateModified', () => {
  it('uses the published date when the file has no history', () => {
    expect(articleDateModified(undefined, '2021-01-14')).toBe('2021-01-14');
  });

  it('ignores the commit that added the file', () => {
    // A 2021 post moved into this repo in 2026 and never edited since.
    const dates = { published: '2026-09-03', modified: '2026-09-03', commits: 1 };
    expect(articleDateModified(dates, '2021-01-14')).toBe('2021-01-14');
  });

  it('uses the last commit when the file was edited after it was added', () => {
    const dates = { published: '2026-09-03', modified: '2026-09-12', commits: 2 };
    expect(articleDateModified(dates, '2019-01-25')).toBe('2026-09-12');
  });

  it('keeps an edit made the same day the file was added', () => {
    // Added and edited on Dec 17, published Dec 16.
    const dates = { published: '2026-12-17', modified: '2026-12-17', commits: 2 };
    expect(articleDateModified(dates, '2026-12-16')).toBe('2026-12-17');
  });

  it('never goes before the published date', () => {
    // Committed ahead of a scheduled publish date.
    const dates = { published: '2026-12-01', modified: '2026-12-03', commits: 2 };
    expect(articleDateModified(dates, '2026-12-08')).toBe('2026-12-08');
  });

  it('reads a full ISO timestamp as its day', () => {
    expect(articleDateModified(undefined, '2024-05-02T00:00:00.000Z')).toBe('2024-05-02');
  });

  it('returns nothing for a date it cannot read', () => {
    expect(articleDateModified(undefined, 'Invalid Date')).toBeUndefined();
  });
});

describe('CONTENT_LINE', () => {
  it('matches every changed line except seoTitle', () => {
    // As git does: "^" matches after a newline, and the line includes its own.
    const line = new RegExp(CONTENT_LINE, 'm');
    expect(line.test("seoTitle: 'Shorter title'\n")).toBe(false);
    for (const text of ['title: A', 'searchable: true', 'see the docs', 'seo: x', '  a', '']) {
      expect(line.test(`${text}\n`)).toBe(true);
    }
  });
});
