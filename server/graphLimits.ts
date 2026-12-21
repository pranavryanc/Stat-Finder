// Graph requests are deliberately bounded per request and share normal search throttling.
// The total protects browser memory and prevents hundreds of expensive historical queries.
export const GRAPH_PAGE_SIZE = 2000
export const GRAPH_MAX_ROWS = 50000
export function searchPageLimit(limit: number | undefined, fallback: number, normalMax: number, graphPage: boolean | undefined) {
  const max = graphPage === true ? GRAPH_PAGE_SIZE : normalMax
  return Math.min(Math.max(1, Number.isSafeInteger(limit) ? limit! : fallback), max)
}
