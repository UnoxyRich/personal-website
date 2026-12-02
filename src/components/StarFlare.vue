<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { clamp, fmt, springOut } from '../theme/motion'

const props = withDefaults(
  defineProps<{
    active: boolean
    size?: number
    color?: string
    delay?: number
  }>(),
  {
    size: 32,
    color: '#1938e6',
    delay: 0.45,
  },
)

const elapsed = ref(0)
const reduced = ref(false)
let raf = 0

function startAnim() {
  if (reduced.value) {
    elapsed.value = 1.6
    return
  }
  cancelAnimationFrame(raf)
  const start = performance.now() + props.delay * 1000
  const tick = (now: number) => {
    const t = (now - start) / 1000
    elapsed.value = Math.max(0, t)
    if (t < 1.5) {
      raf = requestAnimationFrame(tick)
    }
  }
  raf = requestAnimationFrame(tick)
}

onMounted(() => {
  reduced.value = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (reduced.value) {
    elapsed.value = 1.6
    return
  }
  if (props.active) startAnim()
})

watch(
  () => props.active,
  (val) => {
    if (val && elapsed.value < 1.5) startAnim()
  },
)

onBeforeUnmount(() => cancelAnimationFrame(raf))

/** Phase 1 (0..0.34s): cross laser needles; Phase 2 (0.12..0.72s): anamorphic spring star */
const needleScale = computed(() => (reduced.value ? 0 : clamp(elapsed.value / 0.34) * (1 - clamp((elapsed.value - 0.24) / 0.32))))
const starSpring = computed(() => (reduced.value ? 1 : springOut(Math.max(0, elapsed.value - 0.12), 210, 17)))
const flash = computed(() => (reduced.value ? 0 : Math.sin(clamp((elapsed.value - 0.12) / 0.48) * Math.PI)))

const starTransform = computed(() => {
  const s = starSpring.value
  const sx = s * (1 + flash.value * 1.1)
  return `scale(${fmt(sx, 4)}, ${fmt(s, 4)})`
})
</script>

<template>
  <svg
    :width="props.size"
    :height="props.size"
    viewBox="-30 -30 60 60"
    aria-hidden="true"
    class="overflow-visible"
  >
    <!-- Phase 1: laser cross needles -->
    <g v-if="needleScale > 0.01" :opacity="fmt(needleScale, 3)">
      <line
        :x1="fmt(-26 * needleScale, 2)"
        y1="0"
        :x2="fmt(26 * needleScale, 2)"
        y2="0"
        :stroke="props.color"
        stroke-width="1"
      />
      <line
        x1="0"
        :y1="fmt(-26 * needleScale, 2)"
        x2="0"
        :y2="fmt(26 * needleScale, 2)"
        :stroke="props.color"
        stroke-width="1"
      />
    </g>

    <!-- Phase 2: 4-point pinched celestial star with subtle breathing pulse once settled -->
    <g :class="elapsed >= 1.2 ? 'anim-star-breathe' : ''">
      <path
        d="M 0 -22 C 1.8 -5.5 5.5 -1.8 22 0 C 5.5 1.8 1.8 5.5 0 22 C -1.8 5.5 -5.5 1.8 -22 0 C -5.5 -1.8 -1.8 -5.5 0 -22 Z"
        :fill="props.color"
        :style="{ transform: starTransform, transformOrigin: '0px 0px' }"
      />
    </g>
  </svg>
</template>
