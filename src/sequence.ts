export {}
// The movie contains three matched views, side by side, so changing the
// selected render leaves both the viewpoint and time unchanged.
import { crossfade } from './crossfade.ts'
import { traceFrames } from './frame-graph.ts'

const test = document.querySelector<HTMLDetailsElement>('#travel')!
const video = test.querySelector('video')!
const player = test.querySelector<HTMLElement>('.player')!
const play = player.querySelector('button')!
const seek = player.querySelector<HTMLInputElement>('input[type="range"]')!
const counter = player.querySelector('output')!
const labels = player.querySelectorAll<HTMLInputElement>('input[name="renderer"]')
const fps = 24
const frameCount = Number(seek.max)

function setup() {
  const fallback = () => {
    player.classList.remove('active')
    video.controls = true
    play.disabled = true
    test.querySelector<HTMLElement>('.movie-note')!.textContent =
      'Download the synchronized video to see Blender, the original WebGL render and the revised render from left to right.'
  }
  video.addEventListener('error', fallback)
  if (!video.canPlayType('video/mp4') || video.error) return fallback()
  const transition = crossfade(player.querySelector('.movie')!)
  let previous = -1
  const position = () => {
    const view = Array.from(labels).findIndex((input) => input.checked)
    // When paused, blend the two renders at exactly the same frame.
    if (previous >= 0 && previous !== view && video.paused && video.readyState >= 2) {
      const w = video.videoWidth / 3,
        h = video.videoHeight
      transition.capture(w, h, (ctx) => ctx.drawImage(video, previous * w, 0, w, h, 0, 0, w, h))
      transition.reveal()
    }
    previous = view
    video.style.setProperty('--offset', (-100 * view) / 3 + '%')
    video.setAttribute('aria-label', labels[view].value + ' moving camera preview')
  }
  let annotate: ((frame: number) => void) | undefined
  let highlight: (() => void) | undefined
  let graphRequested = false
  const current = () => {
    if (!video.seeking) {
      seek.value = String(Math.min(frameCount, Math.floor(video.currentTime * fps + 0.0001) + 1))
    }
    annotate?.(seek.valueAsNumber)
    counter.textContent = seek.value + ' / ' + frameCount
    seek.setAttribute('aria-valuetext', 'Frame ' + seek.value + ' of ' + frameCount)
  }
  const update = () => {
    current()
    if (!video.paused && !video.ended) requestAnimationFrame(update)
  }
  const scrub = () => {
    transition.clear()
    video.pause()
    const number = seek.valueAsNumber
    video.currentTime = (number - 0.5) / fps
    current()
  }
  const start = async () => {
    if (!video.paused) return video.pause()
    transition.clear()
    if (video.ended || seek.valueAsNumber === frameCount) video.currentTime = 0
    try {
      await video.play()
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return
      fallback()
    }
  }
  play.addEventListener('click', start)
  seek.addEventListener('input', scrub)
  for (const input of labels) input.addEventListener('change', position)
  video.addEventListener('playing', () => {
    play.textContent = 'Pause'
    update()
  })
  video.addEventListener('pause', () => {
    play.textContent = video.ended ? 'Replay' : 'Play'
  })
  video.addEventListener('ended', () => {
    play.textContent = 'Replay'
    current()
  })
  video.addEventListener('seeked', current)
  const sync = () => {
    if (!test.open) return video.pause()
    if (video.readyState === 0) video.preload = 'auto'
    if (!graphRequested) {
      graphRequested = true
      traceFrames(frameCount, (frame) => {
        seek.value = String(frame)
        scrub()
      })
        .then((graph) => {
          if (!graph) return
          annotate = graph.draw
          highlight = graph.highlight
          annotate(seek.valueAsNumber)
          if (location.hash === '#transitions') highlight()
        })
        .catch(() => {
          /* The video still works without the optional trace. */
        })
    }
  }
  test.addEventListener('toggle', sync)
  const followHash = () => {
    if (location.hash === '#travel' || location.hash === '#transitions') test.open = true
    if (location.hash === '#transitions') highlight?.()
  }
  document.querySelector('a[href="#transitions"]')!.addEventListener('click', () => {
    // Expand before the browser computes its native anchor destination.
    test.open = true
    if (location.hash === '#transitions') highlight?.()
  })
  window.addEventListener('hashchange', followHash)
  followHash()
  if (test.open) sync()
  video.controls = false
  player.classList.add('active')
  current()
  position()
}
setup()
