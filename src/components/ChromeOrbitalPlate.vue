<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { clamp, conicRevealMask, easeOutExpo, fmt } from '../theme/motion'
import heroCrestImg from '../assets/art/hero-crest.png'
import cobaltBloomImg from '../assets/art/cobalt-bloom.png'
import silverWavesImg from '../assets/art/silver-waves.jpg'
import darkMarbleImg from '../assets/art/dark-marble.jpg'
import flightStripImg from '../assets/art/flight-strip.jpg'
import butterflySwallowtailImg from '../assets/art/butterfly-swallowtail.png'
import butterflyMonarchRightImg from '../assets/art/butterfly-monarch-right.png'
import butterflyOpenImg from '../assets/art/butterfly-open.png'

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
  const durMs = 2050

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

/** Beat 1: Orbital arcs & dual-180° brushed chrome ring */
const ringProgress = computed(() => (reduced.value ? 1 : easeOutExpo(clamp(progress.value / 0.56))))
const halfArcDash = computed(() => `${fmt(ringProgress.value * 0.502, 4)} 1`)
const outerRimDash = computed(() => `${fmt(ringProgress.value, 4)} 1`)

/** Beat 2: 3-band parallax hero crest + slanted diagonal wipe + focus pull */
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
const slitP = computed(() => (reduced.value ? 1 : easeOutExpo(clamp((progress.value - 0.18) / 0.46))))
const slitClip = computed(() => {
  const half = (1 - slitP.value) * 50
  return `inset(0% ${fmt(half, 3)}% 0% ${fmt(half, 3)}%)`
})
const sunTranslateY = computed(() => (reduced.value ? 0 : (1 - slitP.value) * 34))

/** Beat 3: Centered cobalt bloom 360° conic unfurl + optical focus-pull */
const bloomP = computed(() => (reduced.value ? 1 : easeOutExpo(clamp((progress.value - 0.28) / 0.56))))
const bloomMask = computed(() => (reduced.value ? undefined : conicRevealMask(bloomP.value, 48)))
const bloomBlur = computed(() => (reduced.value || bloomP.value >= 0.995 ? 'none' : `blur(${fmt((1 - bloomP.value) * 10, 2)}px)`))

/** Beat 4: Obsidian butterfly flight strip vertical curtain drop */
const flightP = computed(() => (reduced.value ? 1 : easeOutExpo(clamp((progress.value - 0.44) / 0.54))))
const flightClip = computed(() => `inset(0% 0% ${fmt((1 - flightP.value) * 100, 3)}% 0%)`)
</script>

<template>
  <!-- UNBOXED FREE-FLOATING SCULPTURAL CANVAS (zero rectangular border box!) -->
  <div class="relative w-full">
    <!-- Top-right floating Venetian ocean horizon slit + singular Solar Gold focal disc -->
    <div class="relative z-20 flex items-end justify-end pr-1 sm:pr-4">
      <div class="relative w-full max-w-[360px] xl:max-w-[440px]">
        <!-- Rising Solar Gold disc with living warm corona breath -->
        <div class="relative h-8 overflow-visible">
          <div
            aria-hidden="true"
            class="anim-sun-breathe mx-auto h-14 w-14 rounded-full"
            :style="{
              background: 'radial-gradient(circle at 46% 44%, #ffe45e 0%, #f1cd32 54%, #d8ae1e 100%)',
              transform: `translate3d(0, ${fmt(sunTranslateY, 2)}px, 0)`,
            }"
          />
        </div>
        <!-- Ocean horizon slit floating freely on the ivory canvas -->
        <div
          class="relative h-9 w-full overflow-hidden border-y border-archival-ink/30 bg-archival-ink"
          :style="{ clipPath: slitClip }"
        >
          <img
            :src="silverWavesImg"
            alt="Monochrome silver-gelatin nocturnal ocean ripples"
            class="anim-wave-pan h-full w-[124%] max-w-none object-cover object-center"
          />
        </div>
      </div>
    </div>

    <!-- Unconstrained Free-Floating Centerpiece (Orbital Arcs + Alpine Mountains + Chrome Ring + Cobalt Bloom + Free Butterflies) -->
    <div class="relative -mt-3 aspect-[16/9.2] w-full overflow-visible">
      <!-- Subtle soft watercolor/alabaster atmospheric halo behind sculpture (no hard rectangle!) -->
      <div
        aria-hidden="true"
        class="pointer-events-none absolute left-1/2 top-1/2 h-[112%] w-[96%] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-65"
        style="background: radial-gradient(ellipse 62% 58% at 52% 50%, rgba(236, 235, 228, 0.92) 0%, rgba(244, 243, 239, 0) 74%)"
      />

      <!-- Unclipped Concentric Orbital Drafting Geometry + Living Satellite Beads -->
      <svg
        viewBox="0 0 860 500"
        aria-hidden="true"
        class="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
      >
        <defs>
          <linearGradient id="art-chrome" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#343945" />
            <stop offset="22%" stop-color="#e8eaef" />
            <stop offset="44%" stop-color="#4c5261" />
            <stop offset="68%" stop-color="#f6f7f9" />
            <stop offset="86%" stop-color="#6c7282" />
            <stop offset="100%" stop-color="#2a2f3a" />
          </linearGradient>
        </defs>

        <!-- Vertical & equatorial meridian axes -->
        <line x1="430" y1="-28" x2="430" y2="528" stroke="#14161c" stroke-opacity="0.13" stroke-width="0.85" />
        <line x1="-80" y1="250" x2="900" y2="250" stroke="#14161c" stroke-opacity="0.16" stroke-width="0.85" />

        <!-- Wide free-breathing orbital rings (overflowing naturally!) -->
        <circle
          cx="430"
          cy="250"
          r="248"
          fill="none"
          stroke="#14161c"
          stroke-opacity="0.15"
          stroke-width="0.85"
          pathLength="1"
          :stroke-dasharray="outerRimDash"
        />

        <!-- Counter-rotating dashed architectural precision ring -->
        <g :class="progress >= 0.95 ? 'anim-ring-counter' : ''" style="transform-origin: 430px 250px">
          <circle
            cx="430"
            cy="250"
            r="214"
            fill="none"
            stroke="#14161c"
            stroke-opacity="0.18"
            stroke-width="0.8"
            stroke-dasharray="3 9"
          />
          <!-- Gliding ink satellite bead on outer counter-orbit -->
          <circle cx="644" cy="250" r="3.4" fill="#14161c" />
          <circle cx="216" cy="250" r="2.2" fill="#1938e6" fill-opacity="0.85" />
        </g>

        <!-- Klein-blue inner orbital ring + gliding cobalt satellite bead -->
        <g :class="progress >= 0.95 ? 'anim-orbit-fast' : ''" style="transform-origin: 430px 250px">
          <circle
            cx="430"
            cy="250"
            r="184"
            fill="none"
            stroke="#1938e6"
            stroke-opacity="0.34"
            stroke-width="0.9"
            pathLength="1"
            :stroke-dasharray="outerRimDash"
            transform="rotate(180 430 250)"
          />
          <circle cx="430" cy="66" r="4" fill="#1938e6" />
          <circle cx="430" cy="66" r="8.5" fill="none" stroke="#1938e6" stroke-opacity="0.35" stroke-width="0.8" />
        </g>

        <!-- Dual-180° Counter-Sweeping Metallic Brushed Chrome Ring -->
        <g :class="progress >= 0.96 ? 'anim-ring-rotate' : ''" style="transform-origin: 430px 250px">
          <circle
            cx="430"
            cy="250"
            r="142"
            fill="none"
            stroke="url(#art-chrome)"
            stroke-width="12"
            pathLength="1"
            :stroke-dasharray="halfArcDash"
            transform="rotate(-90 430 250)"
          />
          <circle
            cx="430"
            cy="250"
            r="142"
            fill="none"
            stroke="url(#art-chrome)"
            stroke-width="12"
            pathLength="1"
            :stroke-dasharray="halfArcDash"
            transform="rotate(90 430 250)"
          />
          <circle
            cx="430"
            cy="250"
            r="149"
            fill="none"
            stroke="#14161c"
            stroke-opacity="0.24"
            stroke-width="0.8"
            pathLength="1"
            :stroke-dasharray="outerRimDash"
          />
          <circle
            cx="430"
            cy="250"
            r="135"
            fill="none"
            stroke="#ffffff"
            stroke-opacity="0.5"
            stroke-width="0.8"
            pathLength="1"
            :stroke-dasharray="outerRimDash"
          />
        </g>
      </svg>

      <!-- 3-Band Parallax Hero Alpine Crest floating edge-to-edge on Ivory (true-alpha PNG, zero box!) -->
      <div
        class="pointer-events-none absolute -inset-x-[4%] -bottom-3 top-2"
        :style="{
          filter: crestBlur,
          WebkitMaskImage: crestSlantMask,
          maskImage: crestSlantMask,
          transform: 'translate3d(calc(var(--px, 0) * -14px), calc(var(--py, 0) * -8px), 0)',
        }"
      >
        <div class="anim-crest-drift relative h-full w-full">
          <img
            :src="heroCrestImg"
            alt="Engraved monochrome alpine ridge crest with a Klein-blue ribbon arc"
            class="absolute inset-0 h-full w-full object-contain object-bottom opacity-90"
            :style="{
              clipPath: 'inset(0% 0% 62% 0%)',
              transform: `translate3d(0, ${fmt(-(1 - crestP) * 26, 2)}px, 0)`,
            }"
          />
          <img
            :src="heroCrestImg"
            alt=""
            aria-hidden="true"
            class="absolute inset-0 h-full w-full object-contain object-bottom opacity-90"
            :style="{
              clipPath: 'inset(38% 0% 30% 0%)',
              transform: `translate3d(${fmt(-(1 - crestP) * 22, 2)}px, 0, 0)`,
            }"
          />
          <img
            :src="heroCrestImg"
            alt=""
            aria-hidden="true"
            class="absolute inset-0 h-full w-full object-contain object-bottom opacity-90"
            :style="{
              clipPath: 'inset(70% 0% 0% 0%)',
              transform: `translate3d(0, ${fmt((1 - crestP) * 20, 2)}px, 0)`,
            }"
          />
        </div>
      </div>

      <!-- Equatorial Dark Veined Marble Bar floating freely across the sculpture equator -->
      <div
        class="pointer-events-none absolute -inset-x-[2%] top-1/2 z-10 h-6 -translate-y-1/2 overflow-hidden border-y border-archival-ink/30"
        :style="{ clipPath: slitClip }"
      >
        <img
          :src="darkMarbleImg"
          alt=""
          aria-hidden="true"
          class="anim-wave-pan h-full w-[118%] max-w-none object-cover object-center opacity-90"
        />
      </div>

      <!-- Concentric Cobalt Bloom Cutout (conic unfurl + living breath + subtle cursor parallax) -->
      <div
        class="pointer-events-none absolute left-1/2 top-1/2 z-20 aspect-square w-[36%] -translate-x-1/2 -translate-y-1/2"
        :style="{
          filter: bloomBlur,
          WebkitMaskImage: bloomMask,
          maskImage: bloomMask,
        }"
      >
        <div
          class="h-full w-full"
          style="transform: translate3d(calc(var(--px, 0) * 12px), calc(var(--py, 0) * 10px), 0)"
        >
          <img
            :src="cobaltBloomImg"
            alt="Silver-gelatin macro botanical chrysanthemum with electric Klein-blue core"
            class="anim-bloom-breathe h-full w-full object-contain"
          />
        </div>
      </div>

      <!-- Free-Floating Unconstrained Sumi + Klein-Blue Butterflies fluttering beyond the orbit -->
      <div
        aria-hidden="true"
        class="pointer-events-none absolute -left-[4%] top-[6%] z-30 w-[18%] max-w-[155px]"
        style="transform: translate3d(calc(var(--px, 0) * 22px), calc(var(--py, 0) * 18px), 0)"
      >
        <div class="anim-butterfly-a">
          <img
            :src="butterflySwallowtailImg"
            alt=""
            class="anim-wing-flutter h-auto w-full object-contain drop-shadow-[0_6px_12px_rgba(20,22,28,0.12)]"
          />
        </div>
      </div>

      <div
        aria-hidden="true"
        class="pointer-events-none absolute -right-[2%] bottom-[8%] z-30 hidden w-[14%] max-w-[125px] sm:block"
        style="transform: translate3d(calc(var(--px, 0) * -20px), calc(var(--py, 0) * 15px), 0)"
      >
        <div class="anim-butterfly-b">
          <img
            :src="butterflyMonarchRightImg"
            alt=""
            class="anim-wing-flutter h-auto w-full object-contain"
            style="animation-delay: -0.9s"
          />
        </div>
      </div>
    </div>

    <!-- Offset Lower Obsidian X-Ray Flight Ribbon + Escaping Unconstrained Butterfly -->
    <div class="relative mt-4 flex justify-end">
      <div
        class="relative w-full overflow-hidden border border-archival-ink/25 bg-archival-void lg:w-[92%]"
        :style="{ clipPath: flightClip }"
      >
        <div class="relative aspect-[16/3.8] w-full overflow-hidden">
          <img
            :src="flightStripImg"
            alt="Chronophotographic X-ray study of luminous butterflies gliding toward a stippled Klein-blue orb"
            class="anim-crest-drift h-full w-full object-contain object-center px-4 py-1 sm:px-8"
            style="
              mix-blend-mode: screen;
              filter: contrast(1.06);
              -webkit-mask-image: radial-gradient(ellipse 88% 88% at 50% 50%, #000 68%, transparent 100%);
              mask-image: radial-gradient(ellipse 88% 88% at 50% 50%, #000 68%, transparent 100%);
            "
          />
          <div
            aria-hidden="true"
            class="anim-sun-breathe pointer-events-none absolute right-[12%] top-1/2 h-32 w-32 -translate-y-1/2 rounded-full opacity-35"
            style="
              background: radial-gradient(circle, rgba(25, 56, 230, 0.8) 0%, rgba(25, 56, 230, 0) 70%);
              mix-blend-mode: screen;
            "
          />
        </div>
      </div>

      <!-- Unconstrained sumi butterfly breaking cleanly across the top-left corner of the obsidian flight strip -->
      <div
        aria-hidden="true"
        class="pointer-events-none absolute -top-9 left-[2%] z-30 hidden w-[110px] lg:block"
        style="transform: translate3d(calc(var(--px, 0) * 18px), calc(var(--py, 0) * -14px), 0)"
      >
        <div class="anim-butterfly-b">
          <img
            :src="butterflyOpenImg"
            alt=""
            class="anim-wing-flutter h-auto w-full object-contain"
            style="animation-delay: -1.4s"
          />
        </div>
      </div>
    </div>
  </div>
</template>
