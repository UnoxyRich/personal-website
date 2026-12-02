<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { allTools, toolGroups } from '../content/tools'
import { useInView } from '../composables/useInView'
import BrushReveal from '../components/BrushReveal.vue'
import cobaltVeinImg from '../assets/art/cobalt-vein.jpg'

gsap.registerPlugin(ScrollTrigger)

const sectionRef = ref<HTMLElement | null>(null)
const veinImgRef = ref<HTMLImageElement | null>(null)
const { entered } = useInView(sectionRef, { threshold: 0.12 })

const activeGroup = ref<string>('all')

const tabs = computed(() => [
  { id: 'all', label: 'All', count: allTools.length },
  ...toolGroups.map((g) => ({ id: g.id, label: g.label, count: g.items.length })),
])

const visibleGroups = computed(() =>
  activeGroup.value === 'all' ? toolGroups : toolGroups.filter((g) => g.id === activeGroup.value),
)

let ctx: gsap.Context | null = null

onMounted(() => {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  if (!sectionRef.value || !veinImgRef.value) return
  ctx = gsap.context(() => {
    gsap.fromTo(
      veinImgRef.value,
      { xPercent: 0 },
      {
        xPercent: -10,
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
    id="tools"
    ref="sectionRef"
    class="relative w-full border-t border-archival-ink/15 py-20 md:py-32"
  >
    <div class="mx-auto max-w-[1440px] px-5 md:px-10 lg:px-14">
      <!-- Stacked masthead -->
      <div class="max-w-[60ch]">
        <div class="flex flex-wrap items-baseline gap-x-5 gap-y-2">
          <h2 class="font-editorial optical-hang-md text-5xl font-normal leading-[1.04] tracking-[-0.025em] text-archival-ink md:text-6xl">
            Toolkit
          </h2>
          <BrushReveal
            text="工具体系"
            :active="entered"
            :delay="0.14"
            :end-tracking="8"
            class-name="text-2xl text-archival-slate md:text-3xl"
          />
        </div>
        <p class="mt-4 text-[15px] leading-relaxed text-archival-slate">
          Daily software across engineering, visual editing, local AI inference, and systems work.
        </p>
      </div>

      <!-- Sharp Constructivist Discipline Tabs -->
      <div
        role="tablist"
        aria-label="Filter toolkit by discipline"
        class="mt-10 flex items-center gap-2 overflow-x-auto border-b border-archival-ink/20 pb-3"
      >
        <button
          v-for="tab in tabs"
          :key="tab.id"
          type="button"
          role="tab"
          :aria-selected="activeGroup === tab.id"
          class="archival-press inline-flex shrink-0 items-center gap-2.5 whitespace-nowrap border px-4 py-2 text-xs font-medium uppercase tracking-[0.18em]"
          :class="
            activeGroup === tab.id
              ? 'border-archival-klein bg-archival-klein text-archival-white'
              : 'border-archival-ink/20 bg-transparent text-archival-ink hover:border-archival-ink hover:bg-archival-plate'
          "
          @click="activeGroup = tab.id"
        >
          <span>{{ tab.label }}</span>
          <span
            class="tabular-nums text-[11px]"
            :class="activeGroup === tab.id ? 'text-archival-white/80' : 'text-archival-slate'"
          >
            {{ tab.count }}
          </span>
        </button>
      </div>

      <!-- Grouped Typographic Specimen Cabinet (sparse top hairlines, unboxed gallery breathing room) -->
      <div
        class="mt-10 grid grid-cols-1 gap-x-14 gap-y-12"
        :class="visibleGroups.length > 1 ? 'lg:grid-cols-2' : 'lg:grid-cols-1'"
      >
        <div
          v-for="group in visibleGroups"
          :key="group.id"
          class="border-t border-archival-ink/25 pt-6"
        >
          <div class="flex items-baseline justify-between gap-4">
            <div class="flex items-baseline gap-3">
              <h3 class="font-editorial text-3xl font-normal text-archival-ink">
                {{ group.label }}
              </h3>
              <span class="font-cjk text-sm text-archival-slate">
                {{ group.zhLabel }}
              </span>
            </div>
            <span class="tabular-nums text-xs font-medium tracking-[0.18em] text-archival-klein">
              {{ String(group.items.length).padStart(2, '0') }}
            </span>
          </div>

          <p class="mt-2 max-w-[56ch] text-sm text-archival-slate">
            {{ group.summary }}
          </p>

          <ul class="mt-6 flex flex-wrap gap-2">
            <li
              v-for="tool in group.items"
              :key="tool"
              class="border border-archival-ink/18 bg-archival-ivory-warm px-3.5 py-2 text-sm text-archival-ink transition-colors duration-200 hover:border-archival-klein hover:text-archival-klein"
            >
              {{ tool }}
            </li>
          </ul>
        </div>
      </div>

      <!-- Architectural Cobalt-Vein Mineral Datum Strip with slow horizontal scroll scrub -->
      <div class="mt-16 overflow-hidden border-y border-archival-ink/25 bg-archival-void">
        <div class="relative h-9 w-full overflow-hidden sm:h-11">
          <img
            ref="veinImgRef"
            :src="cobaltVeinImg"
            alt="Obsidian basalt mineral texture streaked with electric Klein-blue and silver quartz veins"
            loading="lazy"
            class="h-full w-[118%] max-w-none object-cover object-center"
          />
        </div>
      </div>
    </div>
  </section>
</template>
