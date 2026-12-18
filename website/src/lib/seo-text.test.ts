import { describe, expect, it } from 'vitest';
import { searchDescription, searchTitle } from './seo-text';

describe('searchTitle', () => {
  it('keeps a title that fits', () => {
    expect(searchTitle('Schema Registry | Hive')).toBe('Schema Registry | Hive');
  });

  it('drops the site suffix when the title is too long', () => {
    const title = 'Federation composition in Rust: up to 40x faster with 20x less memory | Hive';
    expect(searchTitle(title)).toBe(
      'Federation composition in Rust: up to 40x faster with 20x less memory',
    );
  });

  it('drops only as many suffixes as needed', () => {
    expect(searchTitle('Getting started with the client preset | Codegen | The Guild', 50)).toBe(
      'Getting started with the client preset | Codegen',
    );
  });

  it('keeps the version of a dropped suffix', () => {
    const title = 'Comparison with other JavaScript GraphQL Server Libraries | GraphQL Yoga v5';
    expect(searchTitle(title)).toBe(
      'Comparison with other JavaScript GraphQL Server Libraries (v5)',
    );
  });

  it('keeps a long title without a suffix as written', () => {
    const title = 'A'.repeat(80);
    expect(searchTitle(title)).toBe(title);
  });
});

describe('searchDescription', () => {
  it('keeps a description that fits', () => {
    expect(searchDescription('Short and sweet.')).toBe('Short and sweet.');
  });

  it('cuts at the last sentence that fits', () => {
    const first =
      'Hive is a schema registry for GraphQL that tracks changes and usage of your schemas.';
    const description = `${first} It also ships a gateway, a router and a CDN for federated supergraphs everywhere.`;
    expect(searchDescription(description)).toBe(first);
  });

  it('cuts at a word with an ellipsis when no sentence fits', () => {
    const description = `${'word '.repeat(40)}end`;
    const result = searchDescription(description);
    expect(result.length).toBeLessThanOrEqual(160);
    expect(result).toMatch(/word…$/);
  });

  it('collapses whitespace', () => {
    expect(searchDescription('one\n  two')).toBe('one two');
  });
});
