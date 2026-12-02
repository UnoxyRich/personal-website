<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { clamp, conicRevealMask, easeOutExpo, fmt } from '../theme/motion'
import outroLunarImg from '../assets/art/outro-lunar.png'
import outroCosmicDriftImg from '../assets/art/outro-cosmic-drift.jpg'

const props = defineProps<{ active: boolean }>()

const progress = ref(0)
const reduced = ref(false)
let raf = 0

function startAnim() {
  if (reduced.value) {
    progress.value = 1
    return
  }
  cancelAnimationFrame(raf)
  const start = performance.now()
  const durMs = 1750

  const tick = (now: number) => {
    const raw = (now - start) / durMs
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

const shutterP = computed(() => (reduced.value ? 1 : easeOutExpo(clamp(progress.value / 0.45))))
const moonP = computed(() => (reduced.value ? 1 : easeOutExpo(clamp((progress.value - 0.16) / 0.68))))
const doveP = computed(() => (reduced.value ? 1 : easeOutExpo(clamp((progress.value - 0.36) / 0.6))))

const moonMask = computed(() => (reduced.value ? undefined : conicRevealMask(moonP.value, 46)))
const moonBlur = computed(() => (reduced.value || moonP.value >= 0.995 ? 'none' : `blur(${fmt((1 - moonP.value) * 9, 2)}px)`))

/** Pinprick constellation stars framed strictly inside the obsidian void with staggered living twinkle */
const stars = [
  { cx: 12, cy: 14, r: 0.95, op: 0.85, dur: '3.6s', delay: '0s' },
  { cx: 24, cy: 22, r: 0.65, op: 0.6, dur: '4.4s', delay: '-1.2s' },
  { cx: 36, cy: 11, r: 0.78, op: 0.75, dur: '3.1s', delay: '-0.6s' },
  { cx: 18, cy: 68, r: 0.82, op: 0.7, dur: '4.8s', delay: '-2.1s' },
  { cx: 31, cy: 84, r: 0.92, op: 0.8, dur: '3.9s', delay: '-1.5s' },
  { cx: 47, cy: 18, r: 0.65, op: 0.55, dur: '5.1s', delay: '-2.8s' },
  { cx: 88, cy: 16, r: 0.88, op: 0.75, dur: '3.4s', delay: '-0.9s' },
  { cx: 92, cy: 78, r: 0.72, op: 0.65, dur: '4.2s', delay: '-1.9s' },
]
</script>

<template>
  <div class="relative w-full">
    <!-- Klein-Blue architectural vertical pillar anchoring the stepped obsidian cosmic window -->
    <div
      aria-hidden="true"
      class="absolute bottom-0 left-0 top-0 w-[4px] origin-top bg-archival-klein"
      :style="{ transform: `scaleY(${fmt(shutterP, 4)})` }"
    />

    <!-- Stepped Obsidian Cosmic Void (#090a0f) -->
    <div
      class="relative ml-[4px] overflow-hidden border border-archival-ink/25 bg-archival-void"
      :style="{ clipPath: `inset(${fmt((1 - shutterP) * 100, 3)}% 0% 0% 0%)` }"
    >
      <div class="relative aspect-[16/12] w-full overflow-hidden sm:aspect-[16/11]">
        <!-- Subtle architectural horizon & equator drafting lines inside void -->
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden="true"
          class="pointer-events-none absolute inset-0 h-full w-full"
        >
          <line x1="0" y1="34" x2="100" y2="34" stroke="#ffffff" stroke-opacity="0.12" stroke-width="0.22" />
          <line x1="0" y1="50" x2="100" y2="50" stroke="#ffffff" stroke-opacity="0.16" stroke-width="0.22" />
          <line x1="88" y1="50" x2="100" y2="50" stroke="#1938e6" stroke-width="0.85" />
          <!-- Pinprick twinkling constellation stars -->
          <circle
            v-for="(st, idx) in stars"
            :key="idx"
            :cx="st.cx"
            :cy="st.cy"
            :r="st.r * 0.45"
            fill="#ffffff"
            :fill-opacity="st.op"
            class="anim-star-twinkle"
            :style="{ animationDuration: st.dur, animationDelay: st.delay }"
          />
        </svg>

        <!-- Backlit White Dove & Orbital Arcs (feathered screen blend into pure #090a0f void — zero rectangular edge) -->
        <div
          class="pointer-events-none absolute bottom-[6%] left-[3%] w-[52%] sm:w-[48%]"
          :style="{
            opacity: fmt(doveP, 3),
            transform: `translate3d(${fmt(-(1 - doveP) * 24, 2)}px, ${fmt((1 - doveP) * 16, 2)}px, 0)`,
            mixBlendMode: 'screen',
          }"
        >
          <img
            :src="outroCosmicDriftImg"
            alt="Backlit white dove gliding across orbital starlight"
            class="anim-dove-drift h-auto w-full object-contain opacity-95"
            style="
              filter: brightness(0.95) contrast(1.12);
              -webkit-mask-image: radial-gradient(ellipse 76% 74% at 50% 50%, #000 52%, transparent 98%);
              mask-image: radial-gradient(ellipse 76% 74% at 50% 50%, #000 52%, transparent 98%);
            "
          />
        </div>

        <!-- Luminous Pure-White Solar Node framed 100% inside the dark cosmic void with breathing glow -->
        <div
          aria-hidden="true"
          class="anim-solar-node pointer-events-none absolute left-[35%] top-[46%] h-6 w-6 rounded-full"
          :style="{
            opacity: fmt(doveP, 3),
            background:
              'radial-gradient(circle, #ffffff 0%, #ffffff 36%, rgba(255, 255, 255, 0.36) 62%, rgba(255, 255, 255, 0) 100%)',
            boxShadow: '0 0 24px 7px rgba(255, 255, 255, 0.3)',
          }"
        />

        <!-- Giant Silver-Gelatin Lunar Sphere (measured exact limb r = 44.0% at cx=50%, cy=50%) + orbiting satellite -->
        <div
          class="pointer-events-none absolute right-[4%] top-1/2 isolate aspect-square w-[54%] -translate-y-1/2 sm:right-[5%] sm:w-[52%]"
          :style="{
            filter: moonBlur,
            WebkitMaskImage: moonMask,
            maskImage: moonMask,
          }"
        >
          <!-- Orbiting satellite ring around the lunar limb -->
          <svg viewBox="0 0 100 100" aria-hidden="true" class="anim-orbit-fast absolute -inset-[5%] h-[110%] w-[110%] overflow-visible">
            <circle cx="50" cy="50" r="48" fill="none" stroke="#ffffff" stroke-opacity="0.16" stroke-width="0.3" stroke-dasharray="1.5 4" />
            <circle cx="50" cy="2" r="1.25" fill="#ffffff" />
          </svg>
          <img
            :src="outroLunarImg"
            alt="High-detail silver-gelatin full moon partially eclipsed in Klein Blue"
            class="h-full w-full object-contain"
          />

          <!-- Dual-Pass Klein-Blue Lunar Eclipse stacked as independent blend layers for cross-browser parity -->
          <!-- Pass 1: luminous screen overlay (fillOpacity 0.88) -->
          <svg
            viewBox="0 0 100 100"
            aria-hidden="true"
            class="absolute inset-0 h-full w-full"
            style="mix-blend-mode: screen"
          >
            <defs>
              <clipPath id="lunar-eclipse-screen">
                <rect x="50" y="0" width="50" height="100" />
              </clipPath>
            </defs>
            <circle
              cx="50"
              cy="50"
              r="44"
              fill="#1938e6"
              fill-opacity="0.88"
              clip-path="url(#lunar-eclipse-screen)"
            />
          </svg>

          <!-- Pass 2: deep cobalt multiply pass (fillOpacity 0.56) -->
          <svg
            viewBox="0 0 100 100"
            aria-hidden="true"
            class="absolute inset-0 h-full w-full"
            style="mix-blend-mode: multiply"
          >
            <defs>
              <clipPath id="lunar-eclipse-multiply">
                <rect x="50" y="0" width="50" height="100" />
              </clipPath>
            </defs>
            <circle
              cx="50"
              cy="50"
              r="44"
              fill="#1938e6"
              fill-opacity="0.56"
              clip-path="url(#lunar-eclipse-multiply)"
            />
          </svg>

          <!-- Crisp pure-white terminator line right along the eclipse edge -->
          <svg viewBox="0 0 100 100" aria-hidden="true" class="absolute inset-0 h-full w-full">
            <line
              x1="50"
              y1="6"
              x2="50"
              y2="94"
              stroke="#ffffff"
              stroke-width="0.65"
              stroke-opacity="0.95"
            />
          </svg>
        </div>
      </div>
    </div>
  </div>
</template>
