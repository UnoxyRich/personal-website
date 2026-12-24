// Partition the full 76-object export. The same groups drive picking,
// highlights, labels and the original/optimized triangle-count checks.
export const groups = [
  ['Forged chain'],
  [
    'Bracket',
    'Hook collar',
    'Bell',
    'Tongue',
    'Weather cap',
    'Upturned horn',
    'Lip of eaves',
    'Lotus finial',
  ],
  ['Pleated washi'],
  ['Frame', 'Openwork', 'Gilded seam', 'Bronze filament'],
  ['Lower pan', 'Rim', 'Trim', 'Lotus drop', 'Lotus edge'],
]
export const groupIndex = (name: string) => groups.findIndex((g) => g.includes(name.split('.')[0]))
export const poses = [
  { y: 0.239, pitch: -0.12, yaw: 0.51, close: 1 },
  { y: 0.123, pitch: 0.31, yaw: -0.49, close: 0.68 },
  { y: 0.018, pitch: -0.125, yaw: 0.77, close: 0.81 },
  { y: -0.022, pitch: -0.19, yaw: -0.73, close: 0.73 },
  { y: -0.137, pitch: -0.49, yaw: 0.54, close: 0.94 },
]
export const rest = { y: 0, pitch: 0, yaw: 0, close: 0 }
