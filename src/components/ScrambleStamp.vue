<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { clamp, easeOutExpo, fmt, scrambleText } from '../theme/motion'

const props = withDefaults(
  defineProps<{
    text: string
    active: boolean
    delay?: number
    duration?: number
    seed?: number
    className?: string
  }>(),
  {
    delay: 0.12,
    duration: 0.85,
    seed: 19,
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

const display = computed(() => (reduced.value ? props.text : scrambleText(props.text, progress.value, props.seed)))

const rollStyle = computed(() => {
  const e = reduced.value ? 1 : easeOutExpo(progress.value * 1.4)
  return {
    transform: `translate3d(0, ${fmt((1 - e) * 20, 3)}px, 0)`,
  }
})
</script>

<template>
  <span class="inline-block overflow-hidden align-bottom">
    <span class="tabular-nums inline-block" :class="props.className" :style="rollStyle">
      {{ display }}
    </span>
  </span>
</template>
