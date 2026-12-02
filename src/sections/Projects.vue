<script setup lang="ts">
import { computed, ref } from 'vue'
import { PhArrowUpRight, PhGlobe, PhStar } from '@phosphor-icons/vue'
import { projects } from '../content/projects'
import { useInView } from '../composables/useInView'
import BrushReveal from '../components/BrushReveal.vue'
import RegistrationMark from '../components/RegistrationMark.vue'
import alpineHorizonImg from '../assets/art/alpine-horizon-fade.png'
import butterflyOpenImg from '../assets/art/butterfly-open.png'

const sectionRef = ref<HTMLElement | null>(null)
const { entered } = useInView(sectionRef, { threshold: 0.12 })

const featuredProjects = computed(() => projects.filter((p) => p.featured))
const catalogProjects = computed(() => projects.filter((p) => !p.featured))
</script>

<template>
  <section
    id="projects"
    ref="sectionRef"
    class="relative w-full overflow-x-clip border-t border-archival-ink/15 py-20 md:py-28"
  >
    <!-- Free-floating sweeping Alpine Mountain Crest + Butterfly in open top-right ivory canvas -->
    <div
      aria-hidden="true"
      class="pointer-events-none absolute -right-[3%] top-4 z-0 hidden w-[46vw] max-w-[740px] opacity-40 lg:block"
    >
      <img
        :src="alpineHorizonImg"
        alt=""
        loading="lazy"
        class="anim-crest-drift h-auto w-full object-contain"
      />
    </div>

    <div
      aria-hidden="true"
      class="pointer-events-none absolute right-[8%] top-12 z-10 hidden w-[112px] lg:block"
    >
      <div class="anim-butterfly-a">
        <img
          :src="butterflyOpenImg"
          alt=""
          loading="lazy"
          class="anim-wing-flutter h-auto w-full object-contain"
          style="animation-delay: -0.6s"
        />
      </div>
    </div>

    <div class="swiss-canvas relative z-10">
      <!-- Stacked editorial section heading -->
      <div class="max-w-[64ch]">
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
          Pinned GitHub builds and hackathon winners across AI agents, native cross-platform streaming, Rust networking, and web tools.
        </p>
      </div>

      <!-- Row 1: Asymmetric 7fr / 5fr Featured Exhibition Plates (Alabaster vs Obsidian contrast) -->
      <div class="mt-12 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.16fr)_minmax(0,0.84fr)]">
        <article
          v-for="project in featuredProjects"
          :key="project.url"
          class="group relative flex min-h-[320px] flex-col justify-between border p-7 transition-colors duration-300 sm:p-9"
          :class="
            project.surface === 'obsidian'
              ? 'border-archival-ink bg-archival-void text-archival-ivory-warm hover:border-archival-klein'
              : 'border-archival-ink/20 bg-archival-plate text-archival-ink hover:border-archival-klein'
          "
        >
          <RegistrationMark
            class="absolute right-3 top-3"
            :color="project.surface === 'obsidian' ? '#ffffff' : '#14161c'"
          />

          <div>
            <div class="flex flex-wrap items-center justify-between gap-3 pr-6">
              <span
                class="text-[11px] font-medium uppercase tracking-[0.22em]"
                :class="project.surface === 'obsidian' ? 'text-archival-ivory-warm/70' : 'text-archival-klein'"
              >
                {{ project.category }}
              </span>

              <div
                class="tabular-nums flex items-center gap-3 text-[11px] tracking-[0.14em]"
                :class="project.surface === 'obsidian' ? 'text-archival-ivory-warm/65' : 'text-archival-slate'"
              >
                <span v-if="project.language">{{ project.language }}</span>
                <span v-if="project.stars" class="inline-flex items-center gap-1">
                  <PhStar :size="12" weight="fill" />
                  {{ project.stars }}
                </span>
              </div>
            </div>

            <div class="mt-5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h3 class="font-editorial text-3xl font-normal leading-[1.08] tracking-[-0.02em] sm:text-4xl">
                <a
                  :href="project.url"
                  target="_blank"
                  rel="noreferrer"
                  class="transition-colors"
                  :class="
                    project.surface === 'obsidian'
                      ? 'hover:text-archival-gold'
                      : 'hover:text-archival-klein'
                  "
                >
                  {{ project.title }}
                </a>
              </h3>
              <span
                v-if="project.zhSubtitle"
                class="font-cjk text-sm"
                :class="project.surface === 'obsidian' ? 'text-archival-ivory-warm/65' : 'text-archival-slate'"
              >
                {{ project.zhSubtitle }}
              </span>
            </div>

            <div
              v-if="project.award"
              class="mt-2.5 text-xs font-medium tracking-[0.06em]"
              :class="project.surface === 'obsidian' ? 'text-archival-gold' : 'text-archival-klein'"
            >
              {{ project.award }}
            </div>

            <p
              class="mt-4 max-w-[54ch] text-[15px] leading-relaxed"
              :class="project.surface === 'obsidian' ? 'text-archival-ivory-warm/75' : 'text-archival-slate'"
            >
              {{ project.description }}
            </p>
          </div>

          <div
            class="mt-8 flex flex-wrap items-center justify-between gap-4 border-t pt-5 text-[11px] uppercase tracking-[0.11em]"
            :class="
              project.surface === 'obsidian'
                ? 'border-archival-white/15 text-archival-ivory-warm/80'
                : 'border-archival-ink/15 text-archival-ink/80'
            "
          >
            <span class="truncate">{{ project.repoLabel }}</span>

            <div class="flex shrink-0 items-center gap-5 tracking-[0.18em]">
              <a
                v-if="project.liveUrl"
                :href="project.liveUrl"
                target="_blank"
                rel="noreferrer"
                class="inline-flex items-center gap-1.5 font-medium transition-colors"
                :class="
                  project.surface === 'obsidian'
                    ? 'text-archival-gold hover:text-archival-white'
                    : 'text-archival-klein hover:text-archival-ink'
                "
              >
                <PhGlobe :size="14" weight="light" />
                <span>Live</span>
                <PhArrowUpRight :size="13" weight="light" />
              </a>

              <a
                :href="project.url"
                target="_blank"
                rel="noreferrer"
                class="inline-flex items-center gap-1.5 font-medium transition-colors"
                :class="
                  project.surface === 'obsidian'
                    ? 'text-archival-white hover:text-archival-gold'
                    : 'text-archival-ink hover:text-archival-klein'
                "
              >
                <span>Repository</span>
                <PhArrowUpRight :size="14" weight="light" />
              </a>
            </div>
          </div>
        </article>
      </div>

      <!-- Row 2: Symmetric 2x3 Hairline-Ruled Print Catalog Ledger (6 balanced entries) -->
      <div class="mt-8 grid grid-cols-1 border-t border-archival-ink/20 md:grid-cols-2">
        <article
          v-for="(project, idx) in catalogProjects"
          :key="project.url"
          class="group relative flex flex-col justify-between border-b border-archival-ink/15 py-7 transition-colors duration-250 hover:bg-archival-plate/65"
          :class="idx % 2 === 0 ? 'md:border-r md:pr-9' : 'md:pl-9'"
        >
          <span
            aria-hidden="true"
            class="pointer-events-none absolute left-0 top-0 h-[2px] w-full origin-left scale-x-0 bg-archival-klein transition-transform duration-300 group-hover:scale-x-100"
          />

          <div>
            <div class="flex items-center justify-between gap-4">
              <span class="text-[11px] font-medium uppercase tracking-[0.2em] text-archival-slate">
                {{ project.category }}
              </span>

              <div class="tabular-nums flex items-center gap-3 text-[11px] tracking-[0.12em] text-archival-slate">
                <span v-if="project.language">{{ project.language }}</span>
                <span v-if="project.stars" class="inline-flex items-center gap-1 text-archival-ink/75">
                  <PhStar :size="11" weight="fill" />
                  {{ project.stars }}
                </span>
              </div>
            </div>

            <div class="mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h3 class="font-editorial text-2xl font-normal leading-tight text-archival-ink sm:text-[1.75rem]">
                <a
                  :href="project.url"
                  target="_blank"
                  rel="noreferrer"
                  class="transition-colors hover:text-archival-klein"
                >
                  {{ project.title }}
                </a>
              </h3>
              <span v-if="project.award" class="text-xs font-medium text-archival-klein">
                {{ project.award }}
              </span>
            </div>

            <p class="mt-3 max-w-[52ch] text-sm leading-relaxed text-archival-slate">
              {{ project.description }}
            </p>
          </div>

          <div class="mt-5 flex flex-wrap items-center justify-between gap-3 pt-1">
            <span class="text-[11px] tracking-[0.12em] text-archival-ink/60">
              {{ project.repoLabel }}
            </span>

            <!-- Companion links for multi-repo suites (AnimeHeaven iOS / Android / Android TV) -->
            <div v-if="project.subLinks?.length" class="flex flex-wrap items-center gap-4">
              <a
                v-for="sub in project.subLinks"
                :key="sub.url"
                :href="sub.url"
                target="_blank"
                rel="noreferrer"
                class="inline-flex items-center gap-1 text-[11px] font-medium uppercase tracking-[0.16em] text-archival-ink transition-colors hover:text-archival-klein"
              >
                <span>{{ sub.label }}</span>
                <PhArrowUpRight :size="12" weight="light" />
              </a>
            </div>

            <!-- Standard Live + Repository links -->
            <div v-else class="flex items-center gap-4">
              <a
                v-if="project.liveUrl"
                :href="project.liveUrl"
                target="_blank"
                rel="noreferrer"
                class="inline-flex items-center gap-1 text-[11px] font-medium uppercase tracking-[0.16em] text-archival-klein transition-colors hover:text-archival-ink"
              >
                <PhGlobe :size="13" weight="light" />
                <span>Live</span>
                <PhArrowUpRight :size="12" weight="light" />
              </a>

              <a
                :href="project.url"
                target="_blank"
                rel="noreferrer"
                class="inline-flex items-center gap-1 text-[11px] font-medium uppercase tracking-[0.16em] text-archival-ink transition-colors hover:text-archival-klein"
              >
                <span>Repo</span>
                <PhArrowUpRight :size="13" weight="light" />
              </a>
            </div>
          </div>
        </article>
      </div>
    </div>
  </section>
</template>
