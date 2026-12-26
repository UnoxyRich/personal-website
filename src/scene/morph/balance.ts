// Find the same quantile on each side of a pair without sorting both
// entire buffers. A three-way partition also covers repeated coordinates
// along a trunk, on a flat surface or within a clump of leaves.
export function select(ids: Uint32Array, values: Float32Array, start: number, end: number, index: number) {
  let lo = start,
    hi = end
  function swap(a: number, b: number) {
    const tmp = ids[a]
    ids[a] = ids[b]
    ids[b] = tmp
  }
  while (hi - lo > 1) {
    const l = values[ids[lo]],
      m = values[ids[(lo + hi) >> 1]],
      r = values[ids[hi - 1]]
    const pivot = Math.max(Math.min(l, m), Math.min(Math.max(l, m), r))
    let before = lo,
      scan = lo,
      after = hi
    while (scan < after) {
      const v = values[ids[scan]]
      if (v < pivot) swap(scan++, before++)
      else if (v > pivot) swap(scan, --after)
      else scan++
    }
    if (index < before) hi = before
    else if (index >= after) lo = after
    else return
  }
}

export function distribute(data: Float32Array, offset: number, index: number, total: number, size: number) {
  if (size === total) return
  const id = Math.floor((index * size) / total)
  const start = Math.ceil((id * total) / size)

  // A stem has one blade at rest. New growth starts on that stem
  // with zero-length axes, then unfolds into a measured leaf.
  if (index !== start) data.fill(0, offset + 3, offset + 9)
}
