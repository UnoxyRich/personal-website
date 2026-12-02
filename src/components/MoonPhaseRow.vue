<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { clamp, easeOutExpo, fmt } from '../theme/motion'

const props = withDefaults(
  defineProps<{
    active: boolean
    delay?: number
    color?: string
  }>(),
  {
    delay: 0.08,
    color: '#14161c',
  },
)

/** Staggered lunar eclipse phase targets across 6 archival discs */
const targets = [-0.95, -0.58, -0.22, 0.22, 0.62, 1.05]

const progress = ref(0)
const idleTime = ref(0)
const reduced = ref(false)
let raf = 0

function startAnim() {
  if (reduced.value) {
    progress.value = 1
    return
  }
  cancelAnimationFrame(raf)
  const start = performance.now() + props.delay * 1000
  const durMs = 1150

  const tick = (now: number) => {
    const raw = (now - start) / durMs
    if (raw > 0) {
      progress.value = clamp(raw)
      idleTime.value = Math.max(0, (now - start) / 1000)
    }
    raf = requestAnimationFrame(tick)
  }
  raf = requestAnimationFrame(tick)
}

onMounted(() => {
  reduced.value = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (reduced.value) {
    progress.value = 1
    return
  }
  if (props.active) startAnim()
})

watch(
  () => props.active,
  (val) => {
    if (val && progress.value < 0.01) startAnim()
  },
)

onBeforeUnmount(() => cancelAnimationFrame(raf))

const moons = computed(() => {
  const r = 10.5
  return targets.map((phase, i) => {
    const local = reduced.value ? 1 : clamp((progress.value - i * 0.08) / 0.52)
    const rim = easeOutExpo(local)
    const shadowSweep = easeOutExpo(clamp((local - 0.16) / 0.84))
    const startOffset = 2.25 * r
    // Subtle continuous living orbital micro-oscillation once settled
    const livePhase =
      reduced.value || progress.value < 0.98
        ? phase
        : phase + Math.sin(idleTime.value * 0.65 + i * 0.85) * 0.14
    const targetOffset = livePhase * (1.85 * r)
    const dx = startOffset + (targetOffset - startOffset) * shadowSweep
    return {
      id: `moon-clip-${i}`,
      cx: 12 + i * 32,
      cy: 12,
      r,
      dash: `${fmt(rim, 4)} 1`,
      shadowX: 12 + i * 32 + dx,
      isAccent: i === 2,
    }
  })
})
</script>

<template>
  <svg
    width="184"
    height="24"
    viewBox="0 0 184 24"
    aria-hidden="true"
    class="block shrink-0"
  >
    <defs>
      <clipPath v-for="m in moons" :key="m.id" :id="m.id">
        <circle :cx="m.cx" :cy="m.cy" :r="m.r - 0.45" />
      </clipPath>
    </defs>

    <g v-for="m in moons" :key="`disc-${m.id}`">
      <circle
        :cx="m.cx"
        :cy="m.cy"
        :r="m.r"
        fill="none"
        :stroke="m.isAccent ? '#1938e6' : props.color"
        stroke-width="0.95"
        pathLength="1"
        :stroke-dasharray="m.dash"
        :transform="`rotate(-90 ${m.cx} ${m.cy})`"
      />
      <circle
        :cx="fmt(m.shadowX, 2)"
        :cy="m.cy"
        :r="m.r"
        :fill="m.isAccent ? '#1938e6' : props.color"
        :fill-opacity="m.isAccent ? 0.92 : 0.88"
        :clip-path="`url(#${m.id})`"
      />
    </g>
  </svg>
</template>
