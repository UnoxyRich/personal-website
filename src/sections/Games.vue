<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { PhArrowUpRight, PhMagnifyingGlass, PhX } from '@phosphor-icons/vue'
import { coverUrl, otherGames, recentlyPlayed, steamGames, storeUrl, type Game } from '../content/games'
import { useInView } from '../composables/useInView'
import BrushReveal from '../components/BrushReveal.vue'
import RegistrationMark from '../components/RegistrationMark.vue'
import archivalMoonCrescentImg from '../assets/art/archival-moon-crescent.png'

const sectionRef = ref<HTMLElement | null>(null)
const { entered } = useInView(sectionRef, { threshold: 0.1 })

const query = ref('')
const viewMode = ref<'strip' | 'grid'>('strip')
const gridLimit = ref(24)
const failedImages = reactive<Record<string, boolean>>({})

const totalGamesCount = steamGames.length + otherGames.length

/** Curated featured subset for the single kinetic dark-room contact sheet */
const contactSheetGames = computed<Array<Game & { appid: number }>>(() => {
  const priorityTitles = [
    'ELDEN RING',
    'Sekiro: Shadows Die Twice',
    'NieR:Automata',
    'Hollow Knight',
    'Clair Obscur: Expedition 33',
    'Black Myth: Wukong',
    'Cyberpunk 2077',
    'Persona 5 Royal',
    'Hades',
    'Control Ultimate Edition',
    'Devil May Cry 5',
    'Portal 2',
    'Red Dead Redemption 2',
    'The Witcher 3: Wild Hunt',
    'Stellar Blade',
    'Ori and the Will of the Wisps',
    'Ghostrunner',
    'Subnautica',
    'Slay the Spire',
    'Undertale',
  ]
  const byTitle = new Map(steamGames.map((g) => [g.title, g]))
  const picked: Array<Game & { appid: number }> = []
  for (const t of priorityTitles) {
    const found = byTitle.get(t)
    if (found?.appid) picked.push(found as Game & { appid: number })
  }
  return picked
})

const filteredSteam = computed<Game[]>(() => {
  const q = query.value.trim().toLowerCase()
  if (!q) return steamGames
  return steamGames.filter((g) => g.title.toLowerCase().includes(q))
})

const filteredOther = computed<string[]>(() => {
  const q = query.value.trim().toLowerCase()
  if (!q) return otherGames
  return otherGames.filter((g) => g.toLowerCase().includes(q))
})

const showGrid = computed(() => viewMode.value === 'grid' || query.value.trim().length > 0)

const displayedGrid = computed(() =>
  query.value.trim().length > 0 ? filteredSteam.value : filteredSteam.value.slice(0, gridLimit.value),
)

const hasMoreGrid = computed(
  () => query.value.trim().length === 0 && gridLimit.value < filteredSteam.value.length,
)

function clearSearch() {
  query.value = ''
}

function onImgError(title: string) {
  failedImages[title] = true
}
</script>

<template>
  <section
    id="games"
    ref="sectionRef"
    class="relative w-full overflow-x-clip border-t border-archival-ink/15 py-20 md:py-28"
  >
    <!-- Unconstrained floating silver-Klein lunar accent drifting softly in open top-center-right space -->
    <div
      aria-hidden="true"
      class="pointer-events-none absolute -left-20 top-12 z-0 hidden w-[210px] opacity-25 xl:block"
    >
      <img
        :src="archivalMoonCrescentImg"
        alt=""
        loading="lazy"
        class="anim-moon-float h-auto w-full object-contain"
      />
    </div>

    <div class="swiss-canvas relative z-10">
      <!-- Stacked Header + Accessible Search & View Controls -->
      <div class="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(320px,460px)] lg:items-end">
        <div>
          <div class="flex flex-wrap items-baseline gap-x-5 gap-y-2">
            <h2 class="font-editorial optical-hang-md text-5xl font-normal leading-[1.04] tracking-[-0.025em] text-archival-ink md:text-6xl">
              Game Vault
            </h2>
            <BrushReveal
              text="游艺馆藏"
              :active="entered"
              :delay="0.14"
              :end-tracking="8"
              class-name="text-2xl text-archival-slate md:text-3xl"
            />
          </div>
          <p class="mt-4 max-w-[54ch] text-[15px] leading-relaxed text-archival-slate">
            {{ steamGames.length }} Steam library titles and {{ otherGames.length }} off-Steam favorites. Hover a plate to bring the silver-gelatin contact print into color.
          </p>
        </div>

        <!-- Search Input with explicit label above input (WCAG AA compliant) -->
        <div class="flex flex-col gap-2">
          <div class="flex items-center justify-between">
            <label
              for="game-vault-search"
              class="text-[11px] font-medium uppercase tracking-[0.2em] text-archival-ink"
            >
              Search archive
            </label>
            <span class="tabular-nums text-[11px] tracking-[0.16em] text-archival-slate">
              {{ filteredSteam.length + filteredOther.length }} / {{ totalGamesCount }}
            </span>
          </div>

          <div class="relative flex items-center">
            <PhMagnifyingGlass
              :size="16"
              weight="light"
              aria-hidden="true"
              class="pointer-events-none absolute left-3.5 text-archival-ink/60"
            />
            <input
              id="game-vault-search"
              v-model="query"
              type="search"
              placeholder="Filter by title, e.g. Elden Ring, Hollow Knight"
              class="w-full border border-archival-ink/30 bg-archival-ivory-warm py-3 pl-10 pr-10 text-sm text-archival-ink placeholder:text-archival-slate/75 focus:border-archival-klein focus:outline-none"
            />
            <button
              v-if="query"
              type="button"
              aria-label="Clear game search"
              class="absolute right-2 inline-flex h-7 w-7 items-center justify-center text-archival-ink/70 hover:text-archival-klein"
              @click="clearSearch"
            >
              <PhX :size="15" weight="light" />
            </button>
          </div>
        </div>
      </div>

      <!-- Recently Played Steam Telemetry Strip (synced from live steam-metrics.svg) -->
      <div class="mt-8 border-t border-archival-ink/20 pt-5">
        <div class="flex flex-wrap items-baseline justify-between gap-3">
          <div class="flex items-baseline gap-3">
            <h3 class="font-editorial text-xl font-normal text-archival-ink">
              Recently Played
            </h3>
            <span class="font-cjk text-xs text-archival-slate">近期游玩</span>
          </div>
          <span class="text-[11px] uppercase tracking-[0.18em] text-archival-slate">
            Steam activity log
          </span>
        </div>

        <div class="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          <component
            :is="item.appid ? 'a' : 'div'"
            v-for="item in recentlyPlayed"
            :key="item.title"
            :href="item.appid ? storeUrl(item.appid) : undefined"
            :target="item.appid ? '_blank' : undefined"
            :rel="item.appid ? 'noreferrer' : undefined"
            class="group border-l border-archival-ink/20 pl-3.5 transition-colors hover:border-archival-klein"
          >
            <div class="flex items-baseline justify-between gap-2">
              <span class="truncate text-sm font-medium text-archival-ink transition-colors group-hover:text-archival-klein">
                {{ item.title }}
              </span>
              <span v-if="item.hours" class="tabular-nums shrink-0 text-xs font-medium text-archival-klein">
                {{ item.hours }}
              </span>
            </div>
            <div class="mt-0.5 text-[11px] text-archival-slate">
              {{ item.note }}
            </div>
          </component>
        </div>
      </div>

      <!-- Mode Switcher Bar -->
      <div class="mt-8 flex flex-wrap items-center justify-between gap-4 border-b border-archival-ink/15 pb-4">
        <div class="flex items-center gap-2">
          <button
            type="button"
            class="archival-press whitespace-nowrap border px-4 py-2 text-xs font-medium uppercase tracking-[0.18em]"
            :class="
              !showGrid
                ? 'border-archival-ink bg-archival-ink text-archival-ivory-warm'
                : 'border-archival-ink/20 text-archival-ink hover:border-archival-ink'
            "
            @click="
              query = '';
              viewMode = 'strip'
            "
          >
            Contact sheet
          </button>
          <button
            type="button"
            class="archival-press whitespace-nowrap border px-4 py-2 text-xs font-medium uppercase tracking-[0.18em]"
            :class="
              showGrid
                ? 'border-archival-ink bg-archival-ink text-archival-ivory-warm'
                : 'border-archival-ink/20 text-archival-ink hover:border-archival-ink'
            "
            @click="viewMode = 'grid'"
          >
            Full archive ({{ steamGames.length }})
          </button>
        </div>

        <a
          href="https://steamcommunity.com/id/UnoxyRich/"
          target="_blank"
          rel="noreferrer"
          class="inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-[0.18em] text-archival-ink transition-colors hover:text-archival-klein"
        >
          <span>Steam profile</span>
          <PhArrowUpRight :size="14" weight="light" />
        </a>
      </div>

      <!-- Mode 1: Framed Obsidian Dark-Room Contact Sheet (single horizontal marquee on entire site) -->
      <div
        v-if="!showGrid"
        class="contact-sheet-wrap relative mt-8 overflow-hidden border border-archival-ink/25 bg-archival-void py-8 sm:py-10"
      >
        <RegistrationMark color="#ffffff" class="absolute left-3 top-3 z-20" />
        <RegistrationMark color="#ffffff" class="absolute right-3 top-3 z-20" />
        <RegistrationMark color="#ffffff" class="absolute bottom-3 left-3 z-20" />
        <RegistrationMark color="#ffffff" class="absolute bottom-3 right-3 z-20" />

        <!-- Subtle edge masks matching #090a0f void -->
        <div
          aria-hidden="true"
          class="pointer-events-none absolute inset-y-0 left-0 z-10 w-12 bg-gradient-to-r from-archival-void to-transparent sm:w-24"
        />
        <div
          aria-hidden="true"
          class="pointer-events-none absolute inset-y-0 right-0 z-10 w-12 bg-gradient-to-l from-archival-void to-transparent sm:w-24"
        />

        <div class="anim-contact-sheet flex w-max gap-4 px-4 sm:gap-5">
          <a
            v-for="(g, i) in [...contactSheetGames, ...contactSheetGames]"
            :key="`${g.appid}-${i}`"
            :href="storeUrl(g.appid)"
            target="_blank"
            rel="noreferrer"
            class="group block w-[144px] shrink-0 sm:w-[168px]"
          >
            <div class="relative aspect-[2/3] w-full overflow-hidden border border-archival-white/15 bg-archival-ink">
              <div
                class="absolute inset-0 flex items-end bg-archival-void p-3 font-editorial text-sm leading-snug text-archival-ivory-warm/80"
              >
                {{ g.title }}
              </div>
              <img
                v-if="!failedImages[g.title]"
                :src="coverUrl(g.appid)"
                :alt="g.title"
                :loading="i < 12 ? 'eager' : 'lazy'"
                decoding="async"
                draggable="false"
                class="relative z-10 h-full w-full object-cover grayscale contrast-110 transition-all duration-500 ease-out group-hover:scale-[1.03] group-hover:grayscale-0"
                @error="onImgError(g.title)"
              />
            </div>
            <div class="mt-2.5 truncate text-xs text-archival-ivory-warm/75 transition-colors group-hover:text-archival-white">
              {{ g.title }}
            </div>
          </a>
        </div>
      </div>

      <!-- Mode 2: Searchable & Expandable Full Exhibition Grid -->
      <div v-else class="mt-8">
        <div
          v-if="displayedGrid.length > 0"
          class="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6"
        >
          <component
            :is="g.appid ? 'a' : 'div'"
            v-for="g in displayedGrid"
            :key="g.title"
            :href="g.appid ? storeUrl(g.appid) : undefined"
            :target="g.appid ? '_blank' : undefined"
            :rel="g.appid ? 'noreferrer' : undefined"
            class="group flex flex-col"
          >
            <div class="relative aspect-[2/3] w-full overflow-hidden border border-archival-ink/20 bg-archival-plate">
              <img
                v-if="g.appid && !failedImages[g.title]"
                :src="coverUrl(g.appid)"
                :alt="g.title"
                loading="lazy"
                class="h-full w-full object-cover grayscale contrast-105 transition-all duration-500 group-hover:scale-[1.03] group-hover:grayscale-0"
                @error="onImgError(g.title)"
              />
              <div
                v-else
                class="flex h-full w-full flex-col justify-between bg-archival-plate p-3.5 text-archival-ink"
              >
                <span class="h-[2px] w-7 bg-archival-klein" />
                <span class="font-editorial text-lg leading-snug">{{ g.title }}</span>
              </div>
            </div>
            <div class="mt-2 flex items-center justify-between gap-2">
              <span class="truncate text-xs text-archival-ink group-hover:text-archival-klein">
                {{ g.title }}
              </span>
              <PhArrowUpRight
                v-if="g.appid"
                :size="12"
                weight="light"
                class="shrink-0 text-archival-slate group-hover:text-archival-klein"
              />
            </div>
          </component>
        </div>

        <!-- Empty state -->
        <div
          v-else-if="filteredOther.length === 0"
          class="border border-archival-ink/20 bg-archival-plate px-6 py-14 text-center"
        >
          <p class="font-editorial text-2xl text-archival-ink">
            No title matched "{{ query }}".
          </p>
          <p class="mt-2 text-sm text-archival-slate">
            Clear the filter to browse all {{ totalGamesCount }} games in the vault.
          </p>
          <button
            type="button"
            class="archival-press mt-6 bg-archival-ink px-5 py-2.5 text-xs font-medium uppercase tracking-[0.2em] text-archival-ivory-warm hover:bg-archival-klein"
            @click="clearSearch"
          >
            Reset search
          </button>
        </div>

        <!-- Progressive disclosure button for full 128-game library -->
        <div v-if="hasMoreGrid" class="mt-10 flex justify-center">
          <button
            type="button"
            class="archival-press border border-archival-ink/30 bg-archival-ivory-warm px-6 py-3 text-xs font-medium uppercase tracking-[0.2em] text-archival-ink hover:border-archival-klein hover:bg-archival-klein hover:text-archival-white"
            @click="gridLimit = Math.min(filteredSteam.length, gridLimit + 36)"
          >
            Load more titles ({{ displayedGrid.length }} of {{ filteredSteam.length }})
          </button>
        </div>
      </div>

      <!-- Elsewhere (Non-Steam favorites) -->
      <div
        v-if="filteredOther.length > 0"
        class="mt-8 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-archival-ink/15 pt-5"
      >
        <span class="text-[11px] font-medium uppercase tracking-[0.2em] text-archival-slate">
          Off-Steam
        </span>
        <span
          v-for="title in filteredOther"
          :key="title"
          class="border border-archival-ink/20 bg-archival-plate px-3 py-1 text-xs font-medium text-archival-ink"
        >
          {{ title }}
        </span>
      </div>
    </div>
  </section>
</template>
