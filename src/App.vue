<script setup lang="ts">
import ArchivalCanvas from './components/ArchivalCanvas.vue'
import FolioNav from './components/FolioNav.vue'
import Hero from './sections/Hero.vue'
import About from './sections/About.vue'
import Projects from './sections/Projects.vue'
import Tools from './sections/Tools.vue'
import Games from './sections/Games.vue'
import Contact from './sections/Contact.vue'
import { useLenisScroll } from './composables/useLenisScroll'
import { Z_INDEX } from './theme/palette'

const sectionIds = ['hero', 'about', 'projects', 'tools', 'games', 'contact']
const { activeId, activeIndex, scrollTo } = useLenisScroll(sectionIds)
</script>

<template>
  <div class="relative min-h-[100dvh] bg-archival-ivory text-archival-ink">
    <ArchivalCanvas />

    <FolioNav
      :active-id="activeId"
      :active-index="activeIndex"
      :total-sections="sectionIds.length"
      @navigate="scrollTo"
    />

    <main
      id="main-content"
      class="relative md:pl-[8px] xl:pl-[10px]"
      :style="{ zIndex: Z_INDEX.content }"
    >
      <Hero @navigate="scrollTo" />
      <About />
      <Projects />
      <Tools />
      <Games />
      <Contact @navigate="scrollTo" />
    </main>
  </div>
</template>
