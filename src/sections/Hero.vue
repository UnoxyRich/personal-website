<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { PhArrowRight } from '@phosphor-icons/vue'
import MoonPhaseRow from '../components/MoonPhaseRow.vue'
import ScrambleStamp from '../components/ScrambleStamp.vue'
import SlitScanTitle from '../components/SlitScanTitle.vue'
import BrushReveal from '../components/BrushReveal.vue'
import ChromeOrbitalPlate from '../components/ChromeOrbitalPlate.vue'
import StarFlare from '../components/StarFlare.vue'
import RegistrationMark from '../components/RegistrationMark.vue'

const emit = defineEmits<{
  (e: 'navigate', target: string): void
}>()

const heroRef = ref<HTMLElement | null>(null)
const active = ref(false)

let raf = 0
let targetX = 0
let targetY = 0
let curX = 0
let curY = 0

function onPointerMove(e: PointerEvent) {
  if (e.pointerType !== 'mouse') return
  targetX = (e.clientX / window.innerWidth - 0.5) * 2
  targetY = (e.clientY / window.innerHeight - 0.5) * 2
}

onMounted(() => {
  requestAnimationFrame(() => {
    active.value = true
  })

  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  window.addEventListener('pointermove', onPointerMove, { passive: true })

  const loop = () => {
    curX += (targetX - curX) * 0.06
    curY += (targetY - curY) * 0.06
    if (heroRef.value) {
      heroRef.value.style.setProperty('--px', curX.toFixed(4))
      heroRef.value.style.setProperty('--py', curY.toFixed(4))
    }
    raf = requestAnimationFrame(loop)
  }
  raf = requestAnimationFrame(loop)
})

onBeforeUnmount(() => {
  window.removeEventListener('pointermove', onPointerMove)
  cancelAnimationFrame(raf)
})
</script>

<template>
  <section
    id="hero"
    ref="heroRef"
    class="relative min-h-[100dvh] w-full overflow-x-clip pt-[4.5rem] pb-8 md:pt-[5rem] md:pb-10"
  >
    <div class="swiss-canvas relative flex min-h-[calc(100dvh-5.4rem)] flex-col justify-between">
      <!-- Top Datum: 6 living-eclipse Lunar Phase glyphs + telemetry stamp -->
      <div class="flex flex-wrap items-center justify-between gap-4 pb-3.5">
        <div class="flex flex-col gap-1.5">
          <MoonPhaseRow :active="active" :delay="0.06" />
          <ScrambleStamp
            text="UNOX · ARCHIVAL MONOGRAPH"
            :active="active"
            :delay="0.18"
            class-name="text-[11px] font-medium uppercase tracking-[0.28em] text-archival-klein"
          />
        </div>
        <div class="hidden items-center gap-4 sm:flex">
          <span class="tabular-nums text-[11px] uppercase tracking-[0.24em] text-archival-slate">
            Arch Linux · macOS · Windows
          </span>
          <RegistrationMark />
        </div>
      </div>

      <!-- Horizon Datum: Continuous edge-to-edge archival double hairline -->
      <div aria-hidden="true" class="relative mb-5 w-full md:mb-7">
        <div
          class="h-[0.85px] w-full origin-center bg-archival-ink/25 transition-transform duration-1000 ease-out"
          :class="active ? 'scale-x-100' : 'scale-x-0'"
        />
        <div
          class="mt-[5px] h-[0.5px] w-full origin-center bg-archival-ink/12 transition-transform delay-100 duration-1000 ease-out"
          :class="active ? 'scale-x-100' : 'scale-x-0'"
        />
      </div>

      <!-- Full-Canvas 42% / 58% Swiss Exhibition Grid locked onto shared horizontal X-axis -->
      <div class="relative grid flex-1 items-center gap-10 lg:grid-cols-[minmax(0,0.44fr)_minmax(0,0.56fr)] lg:gap-10 xl:gap-14">
        <!-- Subtle full-width horizontal Equator X-axis drafting datum tying Left Masthead to Right Sculpture -->
        <div
          aria-hidden="true"
          class="pointer-events-none absolute inset-x-0 top-1/2 hidden h-[0.75px] -translate-y-1/2 bg-archival-ink/10 lg:block"
        />

        <!-- Left Typographic Monolith (Bigger, X-Axis Aligned, Anchored to Fluid Left Spine) -->
        <div class="relative z-10 flex flex-col justify-between lg:min-h-[540px] lg:py-2">
          <div class="my-auto">
            <!-- Monumental fluid-scaled Newsreader lockup via 22-strip Slit-Scan -->
            <SlitScanTitle
              tag="h1"
              text="UnoxyRich"
              :active="active"
              :delay="0.2"
              :duration="0.92"
              class-name="font-editorial optical-hang-lg text-[clamp(3.6rem,6.3vw,7.4rem)] font-normal leading-[0.92] tracking-[-0.032em] text-archival-ink"
            />
            <SlitScanTitle
              tag="div"
              text="Builder & Editor"
              :active="active"
              :delay="0.36"
              :duration="0.88"
              italic
              class-name="font-editorial optical-hang-md mt-1 text-[clamp(2.2rem,3.8vw,4.45rem)] font-light tracking-[-0.02em] text-archival-ink/90"
            />

            <!-- Signature Klein-Blue X-Axis Punctuation Rule extending cleanly across the column -->
            <div class="my-6 flex items-center gap-3.5 md:my-7">
              <span
                class="block h-[2.5px] w-[84px] origin-left bg-archival-klein transition-transform delay-300 duration-700 ease-out"
                :class="active ? 'scale-x-100' : 'scale-x-0'"
              />
              <span class="block h-[0.85px] flex-1 bg-archival-ink/22" />
            </div>

            <!-- Bilingual Noto Serif SC editorial subtitle via feathered BrushReveal -->
            <div class="text-[clamp(1.4rem,2.1vw,2.35rem)] leading-snug text-archival-ink">
              <BrushReveal text="构筑 · 剪辑 · 游艺" :active="active" :delay="0.5" :end-tracking="11" />
            </div>

            <!-- Larger Editorial Short Intro aligned razor-flush on the Left X-Axis -->
            <p class="font-editorial mt-5 max-w-[42ch] text-[clamp(1.18rem,1.5vw,1.68rem)] font-normal leading-[1.42] tracking-[-0.01em] text-archival-ink/82">
              Building agentic apps, cross-platform tools, and motion edits across macOS, Windows, and Arch Linux.
            </p>

            <!-- Primary + Secondary CTA -->
            <div class="mt-8 flex flex-wrap items-center gap-6">
              <a
                href="#projects"
                class="archival-press inline-flex items-center gap-3 whitespace-nowrap bg-archival-ink px-7 py-3.5 text-xs font-medium uppercase tracking-[0.2em] text-archival-ivory-warm hover:bg-archival-klein hover:text-archival-white"
                @click.prevent="emit('navigate', '#projects')"
              >
                <span>Selected works</span>
                <PhArrowRight :size="15" weight="light" />
              </a>

              <a
                href="#contact"
                class="archival-press inline-flex items-center gap-2 whitespace-nowrap border-b border-archival-ink/40 pb-1 text-xs font-medium uppercase tracking-[0.2em] text-archival-ink hover:border-archival-klein hover:text-archival-klein"
                @click.prevent="emit('navigate', '#contact')"
              >
                <span>Direct contact</span>
              </a>
            </div>
          </div>

          <!-- Left-column bottom credit anchor (3-point vertical spine) -->
          <div class="mt-8 hidden border-t border-archival-ink/15 pt-3.5 lg:block">
            <div class="text-[11.5px] font-medium uppercase tracking-[0.22em] text-archival-ink/85">
              Full-Stack / Cross-Platform / Motion Graphics
            </div>
            <div class="mt-1 text-[12px] tracking-[0.18em] text-archival-slate">
              跨端开发 · 个人作品与创作档案
            </div>
          </div>
        </div>

        <!-- Right Column (56%): Completely Unboxed Free-Floating Archival Sculpture -->
        <div class="relative z-10 flex flex-col justify-center">
          <ChromeOrbitalPlate :active="active" />
        </div>
      </div>

      <!-- Baseline Datum: Full-width Klein-Blue Rail terminating in StarFlare -->
      <div class="mt-6 flex items-center gap-5 md:mt-7">
        <div
          class="h-[1.2px] flex-1 origin-left bg-archival-klein transition-transform delay-500 duration-1000 ease-out"
          :class="active ? 'scale-x-100' : 'scale-x-0'"
        />
        <StarFlare :active="active" :size="28" :delay="0.72" />
      </div>
    </div>
  </section>
</template>
