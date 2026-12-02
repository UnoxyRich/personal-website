<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { clamp, easeOutExpo, fmt } from '../theme/motion'

const props = withDefaults(
  defineProps<{
    text: string
    tag?: 'h1' | 'h2' | 'div' | 'span'
    active: boolean
    delay?: number
    duration?: number
    strips?: number
    italic?: boolean
    className?: string
  }>(),
  {
    tag: 'div',
    delay: 0,
    duration: 0.92,
    strips: 22,
    italic: false,
    className: '',
  },
)

const progress = ref(0)
const reduced = ref(false)
let raf = 0

function startAnim() {
  if (reduced.value) {
    progress.value = 1
    return
  }
  cancelAnimationFrame(raf)
  const start = performance.now() + props.delay * 1000
  const durMs = props.duration * 1000

  const tick = (now: number) => {
    const raw = (now - start) / durMs
    if (raw <= 0) {
      progress.value = 0
      raf = requestAnimationFrame(tick)
      return
    }
    progress.value = clamp(raw)
    if (progress.value < 1) {
      raf = requestAnimationFrame(tick)
    }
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
    if (val && progress.value < 1) startAnim()
  },
)

onBeforeUnmount(() => cancelAnimationFrame(raf))

/** Short-circuit to a single clean DOM node once settled to prevent subpixel strip seams. */
const isSettled = computed(() => reduced.value || progress.value >= 0.998)

const stripFrames = computed(() => {
  const n = props.strips
  const p = progress.value
  const out: Array<{
    clip: string
    transform: string
    opacity: string
    echoTransform: string
    echoOpacity: string
  }> = []

  for (let i = 0; i < n; i++) {
    const leftPct = (i / n) * 100
    const rightPct = 100 - ((i + 1) / n) * 100
    const staggerFrac = (i / Math.max(1, n - 1)) * 0.42
    const local = clamp((p - staggerFrac) / (1 - 0.42))
    const e = easeOutExpo(local)
    const inv = 1 - e

    const tx = inv * (16 + i * 0.85)
    const sx = 1 + inv * 0.24
    const echoTx = inv * (28 + i * 1.15)
    const echoAlpha = Math.sin(local * Math.PI) * 0.42

    out.push({
      clip: `inset(-22% ${fmt(rightPct, 3)}% -22% ${fmt(leftPct, 3)}%)`,
      transform: `translate3d(${fmt(tx, 3)}px, 0, 0) scaleX(${fmt(sx, 4)})`,
      opacity: fmt(clamp(local * 2.4), 3),
      echoTransform: `translate3d(${fmt(echoTx, 3)}px, 0, 0) scaleX(${fmt(1 + inv * 0.34, 4)})`,
      echoOpacity: fmt(echoAlpha, 3),
    })
  }
  return out
})
</script>

<template>
  <component
    :is="props.tag"
    class="relative block select-text"
    :class="[props.italic ? 'italic pb-1 leading-[1.12]' : '', props.className]"
  >
    <!-- Single clean semantic text when settled or reduced-motion -->
    <template v-if="isSettled">
      {{ props.text }}
    </template>

    <!-- 22-strip vertical slit-scan with transient Klein-blue chromatic echo -->
    <template v-else>
      <span class="invisible block" aria-hidden="true">{{ props.text }}</span>
      <span class="sr-only">{{ props.text }}</span>

      <span
        v-for="(s, idx) in stripFrames"
        :key="`echo-${idx}`"
        aria-hidden="true"
        class="pointer-events-none absolute inset-0 block text-archival-klein"
        :style="{
          clipPath: s.clip,
          transform: s.echoTransform,
          transformOrigin: 'left center',
          opacity: s.echoOpacity,
        }"
      >
        {{ props.text }}
      </span>

      <span
        v-for="(s, idx) in stripFrames"
        :key="`ink-${idx}`"
        aria-hidden="true"
        class="pointer-events-none absolute inset-0 block"
        :style="{
          clipPath: s.clip,
          transform: s.transform,
          transformOrigin: 'left center',
          opacity: s.opacity,
        }"
      >
        {{ props.text }}
      </span>
    </template>
  </component>
</template>
