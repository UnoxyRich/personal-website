<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { aboutCopy } from '../content/about'
import { useInView } from '../composables/useInView'
import BrushReveal from '../components/BrushReveal.vue'
import RegistrationMark from '../components/RegistrationMark.vue'
import aboutStudioImg from '../assets/art/about-studio-plate.jpg'

gsap.registerPlugin(ScrollTrigger)

const sectionRef = ref<HTMLElement | null>(null)
const plateImgRef = ref<HTMLImageElement | null>(null)
const { entered } = useInView(sectionRef, { threshold: 0.16 })

let ctx: gsap.Context | null = null

onMounted(() => {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  if (!sectionRef.value || !plateImgRef.value) return
  ctx = gsap.context(() => {
    gsap.fromTo(
      plateImgRef.value,
      { yPercent: -3.5 },
      {
        yPercent: 3.5,
        ease: 'none',
        scrollTrigger: {
          trigger: sectionRef.value,
          start: 'top bottom',
          end: 'bottom top',
          scrub: true,
        },
      },
    )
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
    class="relative w-full py-20 md:py-32"
  >
    <div class="mx-auto max-w-[1440px] px-5 md:px-10 lg:px-14">
      <!-- 42% / 58% Formal Print-Monograph Diptych -->
      <div class="grid items-start gap-12 lg:grid-cols-[minmax(0,0.42fr)_minmax(0,0.58fr)] lg:gap-16">
        <!-- Left Column: Engraved Studio Still-Life Plate on Warm Alabaster -->
        <figure class="relative overflow-hidden border border-archival-ink/15 bg-archival-plate p-6 sm:p-8">
          <RegistrationMark class="absolute left-3 top-3" />
          <RegistrationMark class="absolute right-3 top-3" />
          <RegistrationMark class="absolute bottom-3 left-3" />
          <RegistrationMark class="absolute bottom-3 right-3" />

          <div class="overflow-hidden">
            <img
              ref="plateImgRef"
              :src="aboutStudioImg"
              alt="Copperplate engraving of a drafting compass, 16mm film reel, and glass prism bisected by a Klein-blue meridian line"
              loading="lazy"
              class="mx-auto aspect-[3/4] w-full max-w-[440px] object-contain"
              style="mix-blend-mode: multiply"
            />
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

          <div class="mt-8 space-y-5 max-w-[54ch]">
            <p class="font-editorial text-2xl font-normal leading-[1.4] text-archival-ink md:text-[1.95rem]">
              {{ aboutCopy.lead }}
              <span class="italic text-archival-ink/90">{{ aboutCopy.emphasis }}</span>
            </p>
            <p class="text-base leading-relaxed text-archival-slate">
              {{ aboutCopy.closing }}
            </p>
          </div>

          <!-- 2x2 Typographic Colophon Grid (sparse hairline axes, zero SaaS cards) -->
          <dl class="mt-12 grid grid-cols-1 gap-x-10 gap-y-7 border-t border-archival-ink/20 pt-8 sm:grid-cols-2">
            <div
              v-for="item in aboutCopy.dossier"
              :key="item.label"
              class="baseline-mask border-b border-archival-ink/10 pb-5"
            >
              <div class="baseline-roll" :class="{ 'is-visible': entered }">
                <dt class="text-[11px] font-medium uppercase tracking-[0.22em] text-archival-klein">
                  {{ item.label }}
                </dt>
                <dd class="mt-2 text-[15px] leading-relaxed text-archival-ink">
                  {{ item.value }}
                </dd>
              </div>
            </div>
          </dl>
        </div>
      </div>
    </div>
  </section>
</template>
