<script setup lang="ts">
import { ref } from 'vue'
import { PhArrowUp, PhArrowUpRight, PhCheck, PhCopy } from '@phosphor-icons/vue'
import { contacts } from '../content/contact'
import { socials } from '../content/socials'
import { useInView } from '../composables/useInView'
import SlitScanTitle from '../components/SlitScanTitle.vue'
import BrushReveal from '../components/BrushReveal.vue'
import CosmicOutroPlate from '../components/CosmicOutroPlate.vue'
import StarFlare from '../components/StarFlare.vue'
import cobaltVeinImg from '../assets/art/cobalt-vein.jpg'

const emit = defineEmits<{
  (e: 'navigate', target: string): void
}>()

const sectionRef = ref<HTMLElement | null>(null)
const { entered } = useInView(sectionRef, { threshold: 0.14 })

const copiedValue = ref<string | null>(null)
const statusMessage = ref('')
const year = new Date().getFullYear()
let copyTimer: number | undefined

async function copyHandle(label: string, value: string) {
  try {
    await navigator.clipboard.writeText(value)
    copiedValue.value = value
    statusMessage.value = `${label} copied to clipboard.`
    window.clearTimeout(copyTimer)
    copyTimer = window.setTimeout(() => {
      copiedValue.value = null
      statusMessage.value = ''
    }, 1800)
  } catch {
    statusMessage.value = `Copy failed. Value is ${value}.`
  }
}
</script>

<template>
  <section
    id="contact"
    ref="sectionRef"
    class="relative w-full border-t border-archival-ink/15 pt-20 pb-10 md:pt-24 md:pb-12"
  >
    <div class="mx-auto max-w-[1440px] px-5 md:px-10 lg:px-14">
      <!-- ArtOutroV3 Bookend Composition: Left Channels & Farewell / Right Stepped Cosmic Void -->
      <div class="grid items-center gap-10 lg:grid-cols-[minmax(0,0.44fr)_minmax(0,0.56fr)] lg:gap-14 xl:gap-16">
        <!-- Left Column: Farewell Masthead + Direct Channels + Six Platforms -->
        <div>
          <SlitScanTitle
            tag="h2"
            text="Thanks"
            :active="entered"
            :delay="0.1"
            :duration="0.88"
            class-name="font-editorial optical-hang-lg text-[3.2rem] font-normal leading-[0.94] tracking-[-0.03em] text-archival-ink sm:text-[4.2rem] lg:text-[4.5rem]"
          />
          <SlitScanTitle
            tag="div"
            text="for visiting"
            :active="entered"
            :delay="0.26"
            :duration="0.86"
            italic
            class-name="font-editorial optical-hang-md mt-1 text-[2.1rem] font-light tracking-[-0.02em] text-archival-ink/90 sm:text-[2.7rem] lg:text-[3rem]"
          />

          <div class="my-5 flex items-center gap-3">
            <span class="block h-[2.5px] w-[72px] bg-archival-klein" />
            <span class="block h-[0.75px] flex-1 bg-archival-ink/20" />
          </div>

          <div class="text-[1.35rem] text-archival-ink sm:text-[1.55rem]">
            <BrushReveal text="感谢到访" :active="entered" :delay="0.4" :end-tracking="12" />
          </div>

          <!-- Accessible status region for clipboard announcements -->
          <div class="sr-only" aria-live="polite">{{ statusMessage }}</div>

          <!-- Direct Click-to-Copy Channels -->
          <div class="mt-6 border-t border-archival-ink/20">
            <button
              v-for="c in contacts"
              :key="c.label"
              type="button"
              class="archival-press group flex w-full items-center justify-between gap-4 border-b border-archival-ink/15 py-3 text-left transition-colors hover:bg-archival-plate/70"
              @click="copyHandle(c.label, c.value)"
            >
              <div class="min-w-0">
                <div class="text-[11px] font-medium uppercase tracking-[0.2em] text-archival-slate">
                  {{ c.label }}
                </div>
                <div class="font-editorial mt-0.5 truncate text-lg text-archival-ink transition-colors group-hover:text-archival-klein sm:text-xl">
                  {{ c.value }}
                </div>
              </div>

              <span
                class="inline-flex shrink-0 items-center gap-1.5 border px-3 py-1.5 text-[11px] font-medium uppercase tracking-[0.18em] transition-colors"
                :class="
                  copiedValue === c.value
                    ? 'border-archival-klein bg-archival-klein text-archival-white'
                    : 'border-archival-ink/25 text-archival-ink group-hover:border-archival-klein group-hover:text-archival-klein'
                "
              >
                <PhCheck v-if="copiedValue === c.value" :size="13" weight="bold" />
                <PhCopy v-else :size="13" weight="light" />
                <span>{{ copiedValue === c.value ? 'Copied' : 'Copy' }}</span>
              </span>
            </button>
          </div>

          <!-- Six Platforms Directory (clean 2x3 hairline-ruled typographic index) -->
          <div class="mt-6">
            <div class="text-[11px] font-medium uppercase tracking-[0.22em] text-archival-slate">
              Elsewhere online
            </div>
            <ul class="mt-2.5 grid grid-cols-2 gap-x-6 border-t border-archival-ink/15 sm:grid-cols-3">
              <li
                v-for="s in socials"
                :key="s.url"
                class="border-b border-archival-ink/12"
              >
                <a
                  :href="s.url"
                  target="_blank"
                  rel="noreferrer"
                  class="group flex items-center justify-between gap-2 py-2.5 text-sm font-medium text-archival-ink transition-colors hover:text-archival-klein"
                >
                  <span class="truncate">{{ s.label }}</span>
                  <PhArrowUpRight
                    :size="14"
                    weight="light"
                    class="shrink-0 text-archival-slate transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-archival-klein"
                  />
                </a>
              </li>
            </ul>
          </div>
        </div>

        <!-- Right Column: ArtOutroV3 Stepped Obsidian Cosmic Plate -->
        <div class="relative">
          <CosmicOutroPlate :active="entered" />
        </div>
      </div>

      <!-- Baseline Datum Rail + Lower-Right StarFlare (generous clearance) -->
      <div class="mt-8 flex items-center gap-5 md:mt-10">
        <div
          class="h-[1.2px] flex-1 origin-left bg-archival-klein transition-transform duration-1000 ease-out"
          :class="entered ? 'scale-x-100' : 'scale-x-0'"
        />
        <StarFlare :active="entered" :size="28" :delay="0.45" />
      </div>

      <!-- Unified Bottom Gallery Colophon Row (Cobalt Vein Strip <-> Bilingual Credit <-> Animated Lemniscate <-> Back to Top) -->
      <footer class="mt-6 grid items-center gap-6 sm:grid-cols-[120px_1fr_auto]">
        <div class="hidden h-7 overflow-hidden border border-archival-ink/25 bg-archival-void sm:block">
          <img
            :src="cobaltVeinImg"
            alt=""
            aria-hidden="true"
            loading="lazy"
            class="h-full w-full object-cover object-center"
          />
        </div>

        <div class="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs tracking-[0.14em] text-archival-slate">
          <span>&copy; {{ year }} UnoxyRich</span>
          <span class="font-cjk text-archival-ink/70">星河长明 · 个人档案</span>
          <!-- Animated SVG Lemniscate (infinity symbol) from ArtOutroV3 -->
          <svg
            width="32"
            height="14"
            viewBox="0 0 64 28"
            aria-hidden="true"
            class="shrink-0"
          >
            <path
              d="M 16 14 C 16 6 28 6 32 14 C 36 22 48 22 48 14 C 48 6 36 6 32 14 C 28 22 16 22 16 14 Z"
              fill="none"
              stroke="#1938e6"
              stroke-width="2.1"
              pathLength="1"
              :stroke-dasharray="entered ? '1 0' : '0 1'"
              class="transition-all duration-1000 ease-out"
            />
          </svg>
        </div>

        <button
          type="button"
          class="archival-press inline-flex items-center justify-self-start gap-2 whitespace-nowrap border border-archival-ink/25 px-4 py-2 text-[11px] font-medium uppercase tracking-[0.2em] text-archival-ink hover:border-archival-klein hover:text-archival-klein sm:justify-self-end"
          @click="emit('navigate', '#hero')"
        >
          <span>Back to top</span>
          <PhArrowUp :size="13" weight="light" />
        </button>
      </footer>
    </div>
  </section>
</template>
