import clay from './clay.glsl?raw'
import leaving from './leaving.glsl?raw'
import paint from './paint.glsl?raw'

const chunks: Record<string, string> = { clay, leaving, paint }
export const glsl = (source: string): string =>
  source.replace(/#include <([\w-]+)>/g, (line, name) => (name in chunks ? glsl(chunks[name]) : line))
