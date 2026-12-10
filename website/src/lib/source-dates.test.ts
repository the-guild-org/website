import { describe, expect, it } from 'vitest';
import { sourceDateModified } from './source-dates';

describe('sourceDateModified', () => {
  it("dates this repository's files from their last commit", () => {
    expect(
      sourceDateModified(
        'https://github.com/the-guild-org/website/blob/master/website/src/lib/git-dates.ts',
      ),
    ).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('has no date for unknown repositories, files or URLs', () => {
    expect(
      sourceDateModified('https://github.com/someone/else/blob/main/README.md'),
    ).toBeUndefined();
    expect(
      sourceDateModified('https://github.com/the-guild-org/website/blob/master/does-not-exist.md'),
    ).toBeUndefined();
    expect(sourceDateModified('https://example.com/file.md')).toBeUndefined();
    expect(sourceDateModified(undefined)).toBeUndefined();
  });
});
