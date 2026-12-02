<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { clamp, conicRevealMask, easeOutExpo, fmt } from '../theme/motion'
import RegistrationMark from './RegistrationMark.vue'
import heroCrestImg from '../assets/art/hero-crest.jpg'
import cobaltBloomImg from '../assets/art/cobalt-bloom.png'
import silverWavesImg from '../assets/art/silver-waves.jpg'
import darkMarbleImg from '../assets/art/dark-marble.jpg'
import flightStripImg from '../assets/art/flight-strip.jpg'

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
  const durMs = 2100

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

/** Beat 1 (0.00..0.55): Orbital arcs & dual-180° brushed chrome ring */
const ringProgress = computed(() => (reduced.value ? 1 : easeOutExpo(clamp(progress.value / 0.56))))
const halfArcDash = computed(() => `${fmt(ringProgress.value * 0.502, 4)} 1`)
const outerRimDash = computed(() => `${fmt(ringProgress.value, 4)} 1`)

/** Beat 2 (0.14..0.72): 3-band parallax hero crest + slanted diagonal wipe + focus pull */
const crestP = computed(() => (reduced.value ? 1 : easeOutExpo(clamp((progress.value - 0.12) / 0.58))))
const crestBlur = computed(() => (reduced.value || crestP.value >= 0.995 ? 'none' : `blur(${fmt((1 - crestP.value) * 11, 2)}px)`))
const crestSlantMask = computed(() => {
  if (reduced.value || crestP.value >= 0.996) return undefined
  const span = crestP.value * 64
  const lo = Math.max(0, 50 - span)
  const hi = Math.min(100, 50 + span)
  return `linear-gradient(104deg, transparent ${fmt(Math.max(0, lo - 12), 2)}%, #000 ${fmt(lo, 2)}%, #000 ${fmt(hi, 2)}%, transparent ${fmt(Math.min(100, hi + 12), 2)}%)`
})

/** Beat 2b: Venetian ocean slit & rising Solar Gold disc */
const slitP = computed(() => (reduced.value ? 1 : easeOutExpo(clamp((progress.value - 0.2) / 0.45))))
const slitClip = computed(() => {
  const half = (1 - slitP.value) * 50
  return `inset(0% ${fmt(half, 3)}% 0% ${fmt(half, 3)}%)`
})
const sunTranslateY = computed(() => (reduced.value ? 0 : (1 - slitP.value) * 34))

/** Beat 3 (0.34..0.88): Centered cobalt bloom 360° conic unfurl + optical focus-pull */
const bloomP = computed(() => (reduced.value ? 1 : easeOutExpo(clamp((progress.value - 0.3) / 0.56))))
const bloomMask = computed(() => (reduced.value ? undefined : conicRevealMask(bloomP.value, 48)))
const bloomBlur = computed(() => (reduced.value || bloomP.value >= 0.995 ? 'none' : `blur(${fmt((1 - bloomP.value) * 10, 2)}px)`))

/** Beat 4 (0.48..1.0): Obsidian butterfly flight panel vertical curtain drop */
const flightP = computed(() => (reduced.value ? 1 : easeOutExpo(clamp((progress.value - 0.46) / 0.54))))
const flightClip = computed(() => `inset(0% 0% ${fmt((1 - flightP.value) * 100, 3)}% 0%)`)
</script>

<template>
  <div class="relative w-full">
    <!-- Primary Soft Alabaster Museum Print Plate (#ecebe4) -->
    <div class="relative overflow-hidden border border-archival-ink/15 bg-archival-plate">
      <!-- Registration corner crosshairs -->
      <RegistrationMark class="absolute left-3 top-3 z-20" />
      <RegistrationMark class="absolute right-3 top-3 z-20" />
      <RegistrationMark class="absolute bottom-3 left-3 z-20" />
      <RegistrationMark class="absolute bottom-3 right-3 z-20" />

      <!-- Top-right Venetian ocean horizon slit + singular Solar Gold focal disc -->
      <div class="relative z-10 flex items-end justify-end px-6 pt-4 sm:px-8 sm:pt-5">
        <div class="relative w-full max-w-[300px]">
          <!-- Rising Solar Gold disc (strictly 1 gold element per frame) -->
          <div class="relative h-6 overflow-hidden">
            <div
              aria-hidden="true"
              class="mx-auto h-12 w-12 rounded-full"
              :style="{
                background: 'radial-gradient(circle at 46% 44%, #ffe45e 0%, #f1cd32 54%, #d8ae1e 100%)',
                transform: `translate3d(0, ${fmt(sunTranslateY, 2)}px, 0)`,
              }"
            />
          </div>
          <!-- Ocean horizon bar locking flush to the Horizon Datum -->
          <div
            class="relative h-8 w-full overflow-hidden border-y border-archival-ink/25 bg-archival-ink"
            :style="{ clipPath: slitClip }"
          >
            <img
              :src="silverWavesImg"
              alt="Monochrome silver-gelatin nocturnal ocean ripples"
              class="anim-wave-pan h-full w-[122%] max-w-none object-cover object-center"
            />
          </div>
        </div>
      </div>

      <!-- Main Sculpture Stage (Hero Crest + Concentric Orbital Drafting + Chrome Ring + Cobalt Bloom) -->
      <div class="relative aspect-[16/8.6] w-full overflow-hidden">
        <!-- Clipped concentric orbital drafting geometry (strictly bounded inside plate) -->
        <svg
          viewBox="0 0 800 525"
          aria-hidden="true"
          class="pointer-events-none absolute inset-0 h-full w-full"
        >
          <defs>
            <clipPath id="museum-plate-clip">
              <rect x="0" y="0" width="800" height="525" />
            </clipPath>
            <!-- Playbook Metallic Brushed Chrome SVG Gradient -->
            <linearGradient id="art-chrome" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#343945" />
              <stop offset="22%" stop-color="#e8eaef" />
              <stop offset="44%" stop-color="#4c5261" />
              <stop offset="68%" stop-color="#f6f7f9" />
              <stop offset="86%" stop-color="#6c7282" />
              <stop offset="100%" stop-color="#2a2f3a" />
            </linearGradient>
          </defs>

          <g clip-path="url(#museum-plate-clip)">
            <!-- Horizon & equator drafting axes inside plate -->
            <line
              x1="0"
              y1="262.5"
              x2="800"
              y2="262.5"
              stroke="#14161c"
              stroke-opacity="0.16"
              stroke-width="0.85"
            />
            <line
              x1="400"
              y1="0"
              x2="400"
              y2="525"
              stroke="#14161c"
              stroke-opacity="0.12"
              stroke-width="0.85"
            />

            <!-- Outer fine orbital drafting arcs -->
            <circle
              cx="400"
              cy="262.5"
              r="238"
              fill="none"
              stroke="#14161c"
              stroke-opacity="0.15"
              stroke-width="0.85"
              pathLength="1"
              :stroke-dasharray="outerRimDash"
            />
            <circle
              cx="400"
              cy="262.5"
              r="186"
              fill="none"
              stroke="#1938e6"
              stroke-opacity="0.34"
              stroke-width="0.9"
              pathLength="1"
              :stroke-dasharray="outerRimDash"
              transform="rotate(180 400 262.5)"
            />

            <!-- Dual-180° Counter-Sweeping Metallic Brushed Chrome Ring -->
            <g :class="progress >= 0.98 ? 'anim-ring-rotate' : ''" style="transform-origin: 400px 262.5px">
              <circle
                cx="400"
                cy="262.5"
                r="142"
                fill="none"
                stroke="url(#art-chrome)"
                stroke-width="11.5"
                pathLength="1"
                :stroke-dasharray="halfArcDash"
                transform="rotate(-90 400 262.5)"
              />
              <circle
                cx="400"
                cy="262.5"
                r="142"
                fill="none"
                stroke="url(#art-chrome)"
                stroke-width="11.5"
                pathLength="1"
                :stroke-dasharray="halfArcDash"
                transform="rotate(90 400 262.5)"
              />
              <!-- Fine outer & inner brushed rim highlights -->
              <circle
                cx="400"
                cy="262.5"
                r="149"
                fill="none"
                stroke="#14161c"
                stroke-opacity="0.24"
                stroke-width="0.8"
                pathLength="1"
                :stroke-dasharray="outerRimDash"
              />
              <circle
                cx="400"
                cy="262.5"
                r="135"
                fill="none"
                stroke="#ffffff"
                stroke-opacity="0.45"
                stroke-width="0.8"
                pathLength="1"
                :stroke-dasharray="outerRimDash"
              />
            </g>
          </g>
        </svg>

        <!-- 3-Band Parallax Hero Ink Crest (pure white ground melted via multiply) -->
        <div
          class="pointer-events-none absolute inset-x-4 bottom-2 top-0"
          :style="{
            filter: crestBlur,
            WebkitMaskImage: crestSlantMask,
            maskImage: crestSlantMask,
            mixBlendMode: 'multiply',
          }"
        >
          <!-- Upper band: descending -->
          <img
            :src="heroCrestImg"
            alt="Engraved monochrome alpine ridge crest with a Klein-blue ribbon arc"
            class="absolute inset-0 h-full w-full object-contain object-bottom opacity-85"
            :style="{
              clipPath: 'inset(0% 0% 62% 0%)',
              transform: `translate3d(0, ${fmt(-(1 - crestP) * 26, 2)}px, 0)`,
            }"
          />
          <!-- Middle band: horizontal glide -->
          <img
            :src="heroCrestImg"
            alt=""
            aria-hidden="true"
            class="absolute inset-0 h-full w-full object-contain object-bottom opacity-85"
            :style="{
              clipPath: 'inset(38% 0% 30% 0%)',
              transform: `translate3d(${fmt(-(1 - crestP) * 22, 2)}px, 0, 0)`,
            }"
          />
          <!-- Lower band: rising -->
          <img
            :src="heroCrestImg"
            alt=""
            aria-hidden="true"
            class="absolute inset-0 h-full w-full object-contain object-bottom opacity-85"
            :style="{
              clipPath: 'inset(70% 0% 0% 0%)',
              transform: `translate3d(0, ${fmt((1 - crestP) * 20, 2)}px, 0)`,
            }"
          />
        </div>

        <!-- Single Equatorial Dark Veined Marble Bar -->
        <div
          class="pointer-events-none absolute inset-x-0 top-1/2 z-10 h-6 -translate-y-1/2 overflow-hidden border-y border-archival-ink/30"
          :style="{ clipPath: slitClip }"
        >
          <img
            :src="darkMarbleImg"
            alt=""
            aria-hidden="true"
            class="h-full w-full object-cover object-center opacity-90"
          />
        </div>

        <!-- Concentric Cobalt Bloom Cutout (measured r = 39% -> locks concentrically inside r=142 chrome ring) -->
        <div
          class="pointer-events-none absolute left-1/2 top-1/2 z-20 aspect-square w-[36%] -translate-x-1/2 -translate-y-1/2"
          :style="{
            filter: bloomBlur,
            WebkitMaskImage: bloomMask,
            maskImage: bloomMask,
          }"
        >
          <img
            :src="cobaltBloomImg"
            alt="Silver-gelatin macro botanical chrysanthemum with electric Klein-blue core"
            class="anim-bloom-breathe h-full w-full object-contain"
          />
        </div>
      </div>
    </div>

    <!-- Crisp gallery gutter separating Alabaster Plate from Lower Obsidian Flight Panel -->
    <div
      class="relative mt-4 overflow-hidden border border-archival-ink/25 bg-archival-void"
      :style="{ clipPath: flightClip }"
    >
      <div class="relative aspect-[16/4.1] w-full overflow-hidden">
        <img
          :src="flightStripImg"
          alt="Chronophotographic X-ray study of luminous butterflies gliding toward a stippled Klein-blue orb"
          class="h-full w-full object-contain object-center px-4 py-1 sm:px-8"
          style="
            mix-blend-mode: screen;
            filter: contrast(1.06);
            -webkit-mask-image: radial-gradient(ellipse 88% 88% at 50% 50%, #000 68%, transparent 100%);
            mask-image: radial-gradient(ellipse 88% 88% at 50% 50%, #000 68%, transparent 100%);
          "
        />
        <!-- Subtle stippled Klein-blue atmospheric halo on right third -->
        <div
          aria-hidden="true"
          class="pointer-events-none absolute right-[10%] top-1/2 h-32 w-32 -translate-y-1/2 rounded-full opacity-30"
          style="
            background: radial-gradient(circle, rgba(25, 56, 230, 0.72) 0%, rgba(25, 56, 230, 0) 70%);
            mix-blend-mode: screen;
          "
        />
      </div>
    </div>
  </div>
</template>
