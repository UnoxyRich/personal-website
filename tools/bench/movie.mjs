// Package synchronized before/after/reference previews from the lossless captures.
// node tools/bench/movie.mjs .work/motion public
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const [dir, root] = process.argv.slice(2)
const report = JSON.parse(readFileSync(join(dir, 'motion.json')))
const { width, height, fps } = report.reference
assert.equal(report.rows.length, 48)
assert.equal(fps, 24)
const out = join(root, 'method')
mkdirSync(out, { recursive: true })
mkdirSync(join(root, 'data'), { recursive: true })
const inputs = ['cycles', 'before', 'after'].flatMap(name => ['-framerate', String(fps), '-i', join(dir, name + '-%03d.png')])
// A single track means the three views cannot drift apart during playback or seeking.
const packed = join(out, 'camera-move.mp4')
execFileSync('ffmpeg', ['-v', 'error', '-y', ...inputs, '-filter_complex', 'hstack=inputs=3,scale=out_color_matrix=bt709,format=yuv420p',
  '-frames:v', String(report.frameCount), '-an', '-c:v', 'libx264', '-preset', 'slow', '-crf', '17',
  '-g', '8', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-movflags', '+faststart', packed])
const probe = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', packed]))
assert.equal(probe.streams.length, 1)
const stream = probe.streams[0]
assert.equal(stream.width, width * 3)
assert.equal(stream.height, height)
assert.equal(+stream.nb_frames, report.frameCount)
assert.equal(+stream.duration, report.frameCount / fps)
execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', packed, '-frames:v', '1', '-q:v', '3', join(out, 'camera-move.jpg')])
copyFileSync(join(dir, 'motion.json'), join(root, 'data', 'motion.json'))
