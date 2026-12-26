import { pack } from './panels.mjs'

const [first, second, root] = process.argv.slice(2)
if (!root) throw Error('Pass the two capture folders and the output directory')
pack('sweep', first, root)
pack('return', second, root)
