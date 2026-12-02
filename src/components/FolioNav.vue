<script setup lang="ts">
import { ref } from 'vue'
import { PhList, PhX } from '@phosphor-icons/vue'
import { Z_INDEX } from '../theme/palette'

const props = defineProps<{
  activeId: string
  activeIndex: number
  totalSections: number
}>()

const emit = defineEmits<{
  (e: 'navigate', target: string): void
}>()

const mobileOpen = ref(false)

const links = [
  { id: 'about', label: 'About' },
  { id: 'projects', label: 'Projects' },
  { id: 'tools', label: 'Stack' },
  { id: 'games', label: 'Games' },
  { id: 'contact', label: 'Contact' },
]

function go(id: string) {
  mobileOpen.value = false
  emit('navigate', `#${id}`)
}
</script>

<template>
  <a
    href="#main-content"
    class="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-50 focus:bg-archival-ink focus:px-4 focus:py-2 focus:text-xs focus:uppercase focus:tracking-[0.2em] focus:text-archival-ivory-warm"
  >
    Skip to content
  </a>

  <header
    class="fixed inset-x-0 top-0 h-16 border-b border-archival-ink/15 bg-archival-ivory/90 backdrop-blur-sm md:pl-[8px] xl:pl-[10px]"
    :style="{ zIndex: Z_INDEX.nav }"
  >
    <div class="mx-auto flex h-full max-w-[1440px] items-center justify-between px-5 md:px-10 lg:px-14">
      <!-- Wordmark + live 6-phase lunar scroll progress -->
      <div class="flex items-center gap-5">
        <a
          href="#hero"
          class="font-editorial text-xl tracking-[-0.02em] text-archival-ink transition-colors hover:text-archival-klein"
          @click.prevent="go('hero')"
        >
          Unoxy<span class="italic">Rich</span>
        </a>

        <!-- Compact 6-phase lunar indicator synced to monograph section -->
        <div class="hidden items-center gap-1.5 sm:flex" aria-hidden="true">
          <svg
            v-for="i in props.totalSections"
            :key="i"
            viewBox="0 0 16 16"
            class="h-3 w-3"
          >
            <circle
              cx="8"
              cy="8"
              r="5.2"
              fill="none"
              :stroke="i - 1 === props.activeIndex ? '#1938e6' : '#14161c'"
              :stroke-opacity="i - 1 === props.activeIndex ? 1 : 0.35"
              stroke-width="1"
            />
            <circle
              v-if="i - 1 <= props.activeIndex"
              cx="8"
              cy="8"
              r="3.2"
              :fill="i - 1 === props.activeIndex ? '#1938e6' : '#14161c'"
              :fill-opacity="i - 1 === props.activeIndex ? 1 : 0.72"
            />
          </svg>
        </div>
      </div>

      <!-- Desktop single-line navigation -->
      <nav aria-label="Primary navigation" class="hidden md:block">
        <ul class="flex items-center gap-7 lg:gap-9">
          <li v-for="link in links" :key="link.id">
            <a
              :href="`#${link.id}`"
              class="relative inline-flex items-center py-2 text-[11.5px] font-medium uppercase tracking-[0.22em] whitespace-nowrap transition-colors"
              :class="
                props.activeId === link.id
                  ? 'text-archival-klein'
                  : 'text-archival-ink/75 hover:text-archival-ink'
              "
              @click.prevent="go(link.id)"
            >
              <span>{{ link.label }}</span>
              <span
                class="absolute bottom-0 left-0 h-[1.5px] w-full origin-left bg-archival-klein transition-transform duration-300"
                :class="props.activeId === link.id ? 'scale-x-100' : 'scale-x-0'"
              />
            </a>
          </li>
        </ul>
      </nav>

      <!-- Mobile menu toggle -->
      <button
        type="button"
        class="inline-flex h-10 w-10 items-center justify-center border border-archival-ink/20 text-archival-ink transition-colors hover:border-archival-klein hover:text-archival-klein md:hidden"
        :aria-expanded="mobileOpen"
        aria-label="Toggle navigation menu"
        @click="mobileOpen = !mobileOpen"
      >
        <PhX v-if="mobileOpen" :size="18" weight="light" />
        <PhList v-else :size="18" weight="light" />
      </button>
    </div>

    <!-- Mobile slide-down drawer -->
    <nav
      v-if="mobileOpen"
      aria-label="Mobile navigation"
      class="border-b border-archival-ink/20 bg-archival-ivory px-5 py-5 md:hidden"
    >
      <ul class="flex flex-col divide-y divide-archival-ink/10">
        <li v-for="link in links" :key="link.id">
          <a
            :href="`#${link.id}`"
            class="flex items-center justify-between py-3 text-xs font-medium uppercase tracking-[0.22em]"
            :class="props.activeId === link.id ? 'text-archival-klein' : 'text-archival-ink'"
            @click.prevent="go(link.id)"
          >
            <span>{{ link.label }}</span>
            <span v-if="props.activeId === link.id" class="h-[2px] w-6 bg-archival-klein" />
          </a>
        </li>
      </ul>
    </nav>
  </header>
</template>
