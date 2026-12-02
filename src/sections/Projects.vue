<script setup lang="ts">
import { computed, ref } from 'vue'
import { PhArrowUpRight } from '@phosphor-icons/vue'
import { projects } from '../content/projects'
import { useInView } from '../composables/useInView'
import BrushReveal from '../components/BrushReveal.vue'
import RegistrationMark from '../components/RegistrationMark.vue'

const sectionRef = ref<HTMLElement | null>(null)
const { entered } = useInView(sectionRef, { threshold: 0.12 })

const featuredProjects = computed(() => projects.filter((p) => p.featured))
const catalogProjects = computed(() => projects.filter((p) => !p.featured))
</script>

<template>
  <section
    id="projects"
    ref="sectionRef"
    class="relative w-full border-t border-archival-ink/15 py-20 md:py-32"
  >
    <div class="mx-auto max-w-[1440px] px-5 md:px-10 lg:px-14">
      <!-- Stacked editorial section heading -->
      <div class="max-w-[60ch]">
        <div class="flex flex-wrap items-baseline gap-x-5 gap-y-2">
          <h2 class="font-editorial optical-hang-md text-5xl font-normal leading-[1.04] tracking-[-0.025em] text-archival-ink md:text-6xl">
            Selected Works
          </h2>
          <BrushReveal
            text="作品精选"
            :active="entered"
            :delay="0.14"
            :end-tracking="8"
            class-name="text-2xl text-archival-slate md:text-3xl"
          />
        </div>
        <p class="mt-4 text-[15px] leading-relaxed text-archival-slate">
          Six open-source web tools, network diagnostics, and interactive AI experiments published on GitHub.
        </p>
      </div>

      <!-- Row 1: Asymmetric 7fr / 5fr Featured Exhibition Plates (Alabaster vs Obsidian contrast) -->
      <div class="mt-12 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.18fr)_minmax(0,0.82fr)]">
        <a
          v-for="project in featuredProjects"
          :key="project.url"
          :href="project.url"
          target="_blank"
          rel="noreferrer"
          class="group relative flex min-h-[300px] flex-col justify-between border p-7 transition-colors duration-300 sm:p-9"
          :class="
            project.surface === 'obsidian'
              ? 'border-archival-ink bg-archival-void text-archival-ivory-warm hover:border-archival-klein'
              : 'border-archival-ink/20 bg-archival-plate text-archival-ink hover:border-archival-klein'
          "
        >
          <!-- Corner registration crosshairs -->
          <RegistrationMark
            class="absolute right-3 top-3"
            :color="project.surface === 'obsidian' ? '#ffffff' : '#14161c'"
          />

          <div>
            <div class="flex items-center justify-between gap-4 pr-6">
              <span
                class="text-[11px] font-medium uppercase tracking-[0.22em]"
                :class="project.surface === 'obsidian' ? 'text-archival-ivory-warm/70' : 'text-archival-klein'"
              >
                {{ project.category }}
              </span>
            </div>

            <h3 class="font-editorial mt-5 text-3xl font-normal leading-[1.08] tracking-[-0.02em] sm:text-4xl">
              {{ project.title }}
            </h3>

            <p
              class="mt-4 max-w-[52ch] text-[15px] leading-relaxed"
              :class="project.surface === 'obsidian' ? 'text-archival-ivory-warm/75' : 'text-archival-slate'"
            >
              {{ project.description }}
            </p>
          </div>

          <div
            class="mt-8 flex items-center justify-between gap-4 border-t pt-5 text-[11px] uppercase tracking-[0.11em]"
            :class="
              project.surface === 'obsidian'
                ? 'border-archival-white/15 text-archival-ivory-warm/80'
                : 'border-archival-ink/15 text-archival-ink/80'
            "
          >
            <span class="truncate">{{ project.repoLabel }}</span>
            <span
              class="inline-flex shrink-0 items-center gap-1.5 font-medium tracking-[0.18em] transition-colors"
              :class="
                project.surface === 'obsidian'
                  ? 'text-archival-white group-hover:text-archival-gold'
                  : 'text-archival-ink group-hover:text-archival-klein'
              "
            >
              <span>Repository</span>
              <PhArrowUpRight
                :size="15"
                weight="light"
                class="transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
              />
            </span>
          </div>
        </a>
      </div>

      <!-- Row 2: 2x2 Hairline-Ruled Print Catalog Ledger -->
      <div class="mt-8 grid grid-cols-1 border-t border-archival-ink/20 md:grid-cols-2">
        <a
          v-for="(project, idx) in catalogProjects"
          :key="project.url"
          :href="project.url"
          target="_blank"
          rel="noreferrer"
          class="group relative flex flex-col justify-between border-b border-archival-ink/15 py-7 transition-colors duration-250 hover:bg-archival-plate/65"
          :class="idx % 2 === 0 ? 'md:border-r md:pr-9' : 'md:pl-9'"
        >
          <!-- Klein-blue sweeping top indicator bar on hover -->
          <span
            aria-hidden="true"
            class="pointer-events-none absolute left-0 top-0 h-[2px] w-full origin-left scale-x-0 bg-archival-klein transition-transform duration-300 group-hover:scale-x-100"
          />

          <div>
            <div class="flex items-center justify-between gap-4">
              <span class="text-[11px] font-medium uppercase tracking-[0.2em] text-archival-slate">
                {{ project.category }}
              </span>
              <PhArrowUpRight
                :size="17"
                weight="light"
                class="shrink-0 text-archival-ink/60 transition-all duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-archival-klein"
              />
            </div>

            <div class="mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h3 class="font-editorial text-2xl font-normal leading-tight text-archival-ink transition-colors group-hover:text-archival-klein sm:text-[1.75rem]">
                {{ project.title }}
              </h3>
              <span v-if="project.zhSubtitle" class="font-cjk text-base text-archival-slate">
                {{ project.zhSubtitle }}
              </span>
            </div>

            <p class="mt-3 max-w-[52ch] text-sm leading-relaxed text-archival-slate">
              {{ project.description }}
            </p>
          </div>

          <div class="mt-5 text-[11px] tracking-[0.14em] text-archival-ink/60">
            {{ project.repoLabel }}
          </div>
        </a>
      </div>
    </div>
  </section>
</template>
