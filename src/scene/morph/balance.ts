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

// At unequal densities distribute disjoint pieces of the original triangle
// over its partners. Recursively cut its longest edge in proportion to the
// number of children on either side. Every corner stays on the source face.
function split(data: Float32Array, offset: number, child: number, count: number) {
  while (count > 1) {
    let edge = 0,
      longest = -1
    for (let j = 0; j < 3; j++) {
      const a = offset + 3 * j,
        b = offset + 3 * ((j + 1) % 3)
      const distance =
        (data[a] - data[b]) ** 2 + (data[a + 1] - data[b + 1]) ** 2 + (data[a + 2] - data[b + 2]) ** 2
      if (distance > longest) {
        longest = distance
        edge = j
      }
    }
    const a = offset + 3 * edge,
      b = offset + 3 * ((edge + 1) % 3)
    const mid = count >> 1
    const left = child < mid
    const k = left ? b : a
    for (let d = 0; d < 3; d++) data[k + d] = data[a + d] + (data[b + d] - data[a + d]) * (mid / count)
    if (left) count = mid
    else {
      count -= mid
      child -= mid
    }
  }
}

export function distribute(
  data: Float32Array,
  offset: number,
  index: number,
  total: number,
  size: number,
  leaf: boolean,
) {
  if (size === total) return
  const id = Math.floor((index * size) / total)
  const start = Math.ceil((id * total) / size)
  if (leaf) {
    // A stem has one blade at rest. New growth starts on that stem with
    // two zero-length axes. Its actual other endpoint supplies the lobes.
    if (index !== start) data.fill(0, offset + 3, offset + 9)
  } else {
    const count = Math.ceil(((id + 1) * total) / size) - start
    if (count > 1) split(data, offset, index - start, count)
  }
}
