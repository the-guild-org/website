/**
 * Benchmark fixtures from the "Composition time" table of the post: TypeScript vs the Rust port as a
 * Node-API addon (napi-rs), measured on an Apple M1 Pro with Node.js 26.13.1.
 * edge0 is from https://github.com/fotoetienne/big-federated-graphs.
 */
export const fixtures = [
  { name: 'stars-stuff', subgraphs: 5, tsMs: 2.57, rustMs: 0.37 },
  { name: 'dgs', subgraphs: 11, tsMs: 74.63, rustMs: 13.19 },
  { name: 'huge-schema', subgraphs: 191, tsMs: 434.87, rustMs: 74.67 },
  { name: 'edge0', subgraphs: 745, tsMs: 272_500, rustMs: 6660 },
] as const;
