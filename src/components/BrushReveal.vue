<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { clamp, easeOutExpo, fmt } from '../theme/motion'

const props = withDefaults(
  defineProps<{
    text: string
    active: boolean
    delay?: number
    duration?: number
    endTracking?: number
    className?: string
  }>(),
  {
    delay: 0.25,
    duration: 0.95,
    endTracking: 11,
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

const dynamicStyle = computed(() => {
  const e = reduced.value ? 1 : easeOutExpo(progress.value)
  const tracking = props.endTracking + (1 - e) * 9
  const tx = -(1 - e) * 14
  if (e >= 0.998) {
    return {
      letterSpacing: `${props.endTracking}px`,
      transform: 'translate3d(0, 0, 0)',
    }
  }
  const head = e * 118
  const solid = Math.max(0, head - 18)
  const mask = `linear-gradient(90deg, #000 0%, #000 ${fmt(solid, 2)}%, transparent ${fmt(head, 2)}%, transparent 100%)`
  return {
    letterSpacing: `${fmt(tracking, 3)}px`,
    transform: `translate3d(${fmt(tx, 3)}px, 0, 0)`,
    WebkitMaskImage: mask,
    maskImage: mask,
  }
})
</script>

<template>
  <span class="font-cjk inline-block" :class="props.className" :style="dynamicStyle">
    {{ props.text }}
  </span>
</template>
