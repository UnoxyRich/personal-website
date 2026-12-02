<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { PhArrowUpRight } from '@phosphor-icons/vue'
import { aboutCopy } from '../content/about'
import { useInView } from '../composables/useInView'
import BrushReveal from '../components/BrushReveal.vue'
import RegistrationMark from '../components/RegistrationMark.vue'
import aboutStudioImg from '../assets/art/about-studio-plate.png'
import butterflyMonarchLeftImg from '../assets/art/butterfly-monarch-left.png'
import archivalMoonCrescentImg from '../assets/art/archival-moon-crescent.png'

gsap.registerPlugin(ScrollTrigger)

const sectionRef = ref<HTMLElement | null>(null)
const plateImgRef = ref<HTMLImageElement | null>(null)
const moonFloatRef = ref<HTMLDivElement | null>(null)
const { entered } = useInView(sectionRef, { threshold: 0.14 })

let ctx: gsap.Context | null = null

onMounted(() => {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  if (!sectionRef.value) return
  ctx = gsap.context(() => {
    if (plateImgRef.value) {
      gsap.fromTo(
        plateImgRef.value,
        { yPercent: -4 },
        {
          yPercent: 4,
          ease: 'none',
          scrollTrigger: {
            trigger: sectionRef.value,
            start: 'top bottom',
            end: 'bottom top',
            scrub: true,
          },
        },
      )
    }
    if (moonFloatRef.value) {
      gsap.fromTo(
        moonFloatRef.value,
        { yPercent: 12 },
        {
          yPercent: -12,
          ease: 'none',
          scrollTrigger: {
            trigger: sectionRef.value,
            start: 'top bottom',
            end: 'bottom top',
            scrub: true,
          },
        },
      )
    }
  }, sectionRef)
})

onBeforeUnmount(() => {
  ctx?.revert()
  ctx = null
})
</script>

<template>
  <section
    id="about"
    ref="sectionRef"
    class="relative w-full overflow-x-clip py-20 md:py-28"
  >
    <!-- Unconstrained Floating Klein-Washed Archival Moon bleeding freely off far-right canvas margin -->
    <div
      ref="moonFloatRef"
      aria-hidden="true"
      class="pointer-events-none absolute -right-14 top-10 z-0 hidden w-[260px] xl:block 2xl:w-[320px]"
    >
      <div class="anim-moon-float relative">
        <svg viewBox="0 0 300 300" class="anim-ring-counter absolute -inset-6 h-[calc(100%+3rem)] w-[calc(100%+3rem)] overflow-visible">
          <circle cx="150" cy="150" r="142" fill="none" stroke="#14161c" stroke-opacity="0.14" stroke-width="0.85" stroke-dasharray="3 8" />
          <circle cx="150" cy="8" r="3" fill="#1938e6" />
        </svg>
        <img
          :src="archivalMoonCrescentImg"
          alt=""
          loading="lazy"
          class="h-auto w-full object-contain opacity-88"
        />
      </div>
    </div>

    <div class="swiss-canvas relative z-10">
      <!-- 42% / 58% Open-Canvas Print-Monograph Diptych (zero enclosed box!) -->
      <div class="grid items-center gap-12 lg:grid-cols-[minmax(0,0.42fr)_minmax(0,0.58fr)] lg:gap-16">
        <!-- Left Column: Unboxed Copperplate Studio Still-Life floating directly on Ivory via multiply -->
        <figure class="relative flex items-center justify-center py-6">
          <!-- Open orbital drafting halo behind the engraving (unboxed!) -->
          <svg
            viewBox="0 0 460 460"
            aria-hidden="true"
            class="pointer-events-none absolute left-1/2 top-1/2 w-[92%] max-w-[460px] -translate-x-1/2 -translate-y-1/2 overflow-visible"
          >
            <circle cx="230" cy="230" r="210" fill="none" stroke="#14161c" stroke-opacity="0.12" stroke-width="0.85" />
            <g class="anim-ring-rotate" style="transform-origin: 230px 230px">
              <circle cx="230" cy="230" r="176" fill="none" stroke="#1938e6" stroke-opacity="0.22" stroke-width="0.8" stroke-dasharray="4 10" />
              <circle cx="406" cy="230" r="3.2" fill="#1938e6" />
            </g>
          </svg>

          <RegistrationMark class="absolute left-2 top-2" />
          <RegistrationMark class="absolute bottom-2 right-2" />

          <img
            ref="plateImgRef"
            :src="aboutStudioImg"
            alt="Copperplate engraving of a drafting compass, 16mm film reel, and glass prism bisected by a Klein-blue meridian line"
            loading="lazy"
            class="relative z-10 mx-auto aspect-[3/4] w-full max-w-[460px] object-contain"
          />

          <!-- Free-floating butterfly fluttering freely near the upper-right meridian -->
          <div
            aria-hidden="true"
            class="pointer-events-none absolute right-[4%] top-[8%] z-20 w-[108px] sm:w-[126px]"
          >
            <div class="anim-butterfly-b">
              <img
                :src="butterflyMonarchLeftImg"
                alt=""
                loading="lazy"
                class="anim-wing-flutter h-auto w-full object-contain"
              />
            </div>
          </div>
        </figure>

        <!-- Right Column: Editorial Manifesto & 2x2 Hairline Dossier -->
        <div class="lg:border-l lg:border-archival-ink/15 lg:pl-12 xl:pl-16">
          <div class="flex flex-wrap items-baseline gap-x-5 gap-y-2">
            <h2 class="font-editorial optical-hang-md text-5xl font-normal leading-[1.04] tracking-[-0.025em] text-archival-ink md:text-6xl">
              About
            </h2>
            <BrushReveal
              text="关于"
              :active="entered"
              :delay="0.16"
              :end-tracking="8"
              class-name="text-2xl text-archival-slate md:text-3xl"
            />
          </div>

          <div class="mt-5 h-[2px] w-16 bg-archival-klein" />

          <div class="mt-7 space-y-4 max-w-[56ch]">
            <p class="font-editorial text-2xl font-normal leading-[1.38] text-archival-ink md:text-[1.95rem]">
              {{ aboutCopy.lead }}
              <span class="italic text-archival-ink/90">{{ aboutCopy.emphasis }}</span>
            </p>
            <p class="text-base leading-relaxed text-archival-slate">
              {{ aboutCopy.closing }}
            </p>
          </div>

          <!-- 2x2 Typographic Colophon Grid -->
          <dl class="mt-10 grid grid-cols-1 gap-x-10 gap-y-6 border-t border-archival-ink/20 pt-7 sm:grid-cols-2">
            <div
              v-for="item in aboutCopy.dossier"
              :key="item.label"
              class="baseline-mask border-b border-archival-ink/10 pb-4"
            >
              <div class="baseline-roll" :class="{ 'is-visible': entered }">
                <dt class="text-[11px] font-medium uppercase tracking-[0.22em] text-archival-klein">
                  {{ item.label }}
                </dt>
                <dd class="mt-1.5 text-[15px] leading-relaxed text-archival-ink">
                  {{ item.value }}
                </dd>
              </div>
            </div>
          </dl>
        </div>
      </div>

      <!-- Honors & Recognition Exhibition Strip -->
      <div class="mt-16 border-t border-archival-ink/20 pt-9">
        <div class="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <h3 class="font-editorial text-2xl font-normal tracking-[-0.015em] text-archival-ink sm:text-3xl">
            Honors
          </h3>
          <span class="font-cjk text-base text-archival-slate">荣誉与奖项</span>
        </div>

        <div class="mt-6 grid grid-cols-1 gap-6 md:grid-cols-3 md:gap-0 md:divide-x md:divide-archival-ink/15">
          <div
            v-for="(award, idx) in aboutCopy.awards"
            :key="award.title"
            class="flex flex-col justify-between border-t border-archival-ink/12 pt-5 md:border-t-0 md:pt-0"
            :class="idx === 0 ? 'md:pr-8' : idx === 1 ? 'md:px-8' : 'md:pl-8'"
          >
            <div>
              <div class="flex items-center justify-between gap-3">
                <span class="tabular-nums text-[11px] font-medium tracking-[0.2em] text-archival-klein">
                  {{ award.date }}
                </span>
                <span class="text-[11px] font-medium uppercase tracking-[0.18em] text-archival-slate">
                  {{ award.result }}
                </span>
              </div>

              <div class="font-editorial mt-3 text-2xl font-normal leading-snug text-archival-ink">
                {{ award.title }}
              </div>
              <div class="font-cjk mt-1 text-sm text-archival-slate">
                {{ award.zhTitle }}
              </div>
            </div>

            <div class="mt-4">
              <a
                v-if="award.url && award.project"
                :href="award.url"
                target="_blank"
                rel="noreferrer"
                class="inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-[0.16em] text-archival-ink transition-colors hover:text-archival-klein"
              >
                <span>{{ award.project }}</span>
                <PhArrowUpRight :size="13" weight="light" />
              </a>
              <span v-else class="text-xs tracking-[0.14em] text-archival-slate">
                Competitive Programming
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>
