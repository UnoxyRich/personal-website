// Each FBX import is kept in native triangle order after conversion to the
// common Y-up metre coordinate system. The final byte per face describes
// the preview material. No native editor shading is implied.
export function unpackImport(bytes: ArrayBuffer) {
  const view = new DataView(bytes)
  const count = view.getUint32(4, true)
  if (view.getUint32(0, true) !== 1 || count === 0 || bytes.byteLength !== 8 + 37 * count)
    throw Error('Invalid Kōyō editor mesh')
  const position = new Float32Array(bytes, 8, count * 9)
  const material = new Uint8Array(bytes, 8 + 36 * count, count)
  return { position, material, count }
}
