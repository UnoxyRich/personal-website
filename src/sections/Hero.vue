<script setup lang="ts">
import { onMounted, ref } from 'vue'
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

const active = ref(false)

onMounted(() => {
  requestAnimationFrame(() => {
    active.value = true
  })
})
</script>

<template>
  <section
    id="hero"
    class="relative min-h-[100dvh] w-full pt-[4.6rem] pb-8 md:pt-20 md:pb-10"
  >
    <div class="mx-auto flex min-h-[calc(100dvh-5.5rem)] max-w-[1440px] flex-col justify-between px-5 md:px-10 lg:px-14">
      <!-- Top Datum: 6 live-eclipse Lunar Phase glyphs + telemetry stamp -->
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
        <div class="hidden items-center gap-3 sm:flex">
          <RegistrationMark />
        </div>
      </div>

      <!-- Horizon Datum: Continuous archival double hairline -->
      <div aria-hidden="true" class="relative mb-5 w-full md:mb-6">
        <div
          class="h-[0.85px] w-full origin-center bg-archival-ink/25 transition-transform duration-1000 ease-out"
          :class="active ? 'scale-x-100' : 'scale-x-0'"
        />
        <div
          class="mt-[5px] h-[0.5px] w-full origin-center bg-archival-ink/12 transition-transform delay-100 duration-1000 ease-out"
          :class="active ? 'scale-x-100' : 'scale-x-0'"
        />
      </div>

      <!-- Core 38% / 62% Asymmetric Swiss Exhibition Grid -->
      <div class="grid flex-1 items-stretch gap-8 lg:grid-cols-[minmax(0,0.40fr)_minmax(0,0.60fr)] lg:gap-12 xl:gap-16">
        <!-- Left Typographic Monolith (3-point vertical anchor) -->
        <div class="flex flex-col justify-between lg:pt-5 lg:pb-1">
          <div>
            <!-- Two-line monumental Newsreader display lockup via 22-strip Slit-Scan -->
            <SlitScanTitle
              tag="h1"
              text="UnoxyRich"
              :active="active"
              :delay="0.22"
              :duration="0.92"
              class-name="font-editorial optical-hang-lg text-[3.4rem] font-normal leading-[0.94] tracking-[-0.03em] text-archival-ink sm:text-[4.5rem] lg:text-[4.9rem] xl:text-[5.7rem]"
            />
            <SlitScanTitle
              tag="div"
              text="Builder & Editor"
              :active="active"
              :delay="0.38"
              :duration="0.88"
              italic
              class-name="font-editorial optical-hang-md mt-1 text-[2.2rem] font-light tracking-[-0.02em] text-archival-ink/90 sm:text-[2.85rem] lg:text-[3.05rem] xl:text-[3.5rem]"
            />

            <!-- Signature Klein-Blue Punctuation Bar + hairline extension -->
            <div class="my-5 flex items-center gap-3 md:my-6">
              <span
                class="block h-[2.5px] w-[72px] origin-left bg-archival-klein transition-transform delay-300 duration-700 ease-out"
                :class="active ? 'scale-x-100' : 'scale-x-0'"
              />
              <span class="block h-[0.75px] flex-1 bg-archival-ink/20" />
            </div>

            <!-- Bilingual Noto Serif SC editorial subtitle via feathered BrushReveal -->
            <div class="text-[1.4rem] leading-snug text-archival-ink sm:text-[1.65rem]">
              <BrushReveal text="构筑 · 剪辑 · 游艺" :active="active" :delay="0.52" :end-tracking="10" />
            </div>

            <!-- Concise subtext (<= 18 words) -->
            <p class="mt-4 max-w-[44ch] text-[15px] leading-relaxed text-archival-slate">
              Turning rough ideas into clean web pages, practical tools, motion edits, and experiments built for real use.
            </p>

            <!-- Primary + Quiet Secondary CTA -->
            <div class="mt-7 flex flex-wrap items-center gap-5">
              <a
                href="#projects"
                class="archival-press inline-flex items-center gap-3 whitespace-nowrap bg-archival-ink px-6 py-3 text-xs font-medium uppercase tracking-[0.2em] text-archival-ivory-warm hover:bg-archival-klein hover:text-archival-white"
                @click.prevent="emit('navigate', '#projects')"
              >
                <span>Selected works</span>
                <PhArrowRight :size="15" weight="light" />
              </a>

              <a
                href="#contact"
                class="archival-press inline-flex items-center gap-2 whitespace-nowrap border-b border-archival-ink/35 pb-1 text-xs font-medium uppercase tracking-[0.2em] text-archival-ink hover:border-archival-klein hover:text-archival-klein"
                @click.prevent="emit('navigate', '#contact')"
              >
                <span>Direct contact</span>
              </a>
            </div>
          </div>

          <!-- Left-column bottom credit anchor (3-point vertical spine) -->
          <div class="mt-8 hidden border-t border-archival-ink/15 pt-3.5 lg:block">
            <div class="text-[11.5px] font-medium uppercase tracking-[0.22em] text-archival-ink/85">
              Web Design / Software / Motion Graphics
            </div>
            <div class="mt-1 text-[12px] tracking-[0.18em] text-archival-slate">
              个人作品与创作档案
            </div>
          </div>
        </div>

        <!-- Right Column (62%): Museum Alabaster Plate Sculpture + Obsidian Flight Strip -->
        <div class="relative flex flex-col justify-center">
          <ChromeOrbitalPlate :active="active" />
        </div>
      </div>

      <!-- Baseline Datum: Continuous Klein-Blue Rail terminating in StarFlare -->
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
