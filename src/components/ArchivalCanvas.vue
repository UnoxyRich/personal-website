<script setup lang="ts">
import { useGrainTile } from '../composables/useGrainTile'
import { Z_INDEX } from '../theme/palette'

const grainUrl = useGrainTile()
</script>

<template>
  <!-- Ambient museum gallery vignette -->
  <div
    aria-hidden="true"
    class="pointer-events-none fixed inset-0"
    :style="{
      zIndex: Z_INDEX.vignette,
      background:
        'radial-gradient(ellipse 80% 74% at 46% 48%, rgba(255, 255, 253, 0.72) 0%, rgba(244, 243, 239, 0) 66%, rgba(210, 205, 194, 0.34) 100%)',
    }"
  />

  <!-- Far-left solid Klein-blue architectural spine (desktop, ArtIntroV4 signature) -->
  <div
    aria-hidden="true"
    class="pointer-events-none fixed left-0 top-0 hidden h-[100dvh] w-[8px] bg-archival-klein md:block xl:w-[10px]"
    :style="{ zIndex: Z_INDEX.spine }"
  />

  <!-- Deterministic pre-baked 160x160 archival paper grain tile (zero shimmer) -->
  <div
    v-if="grainUrl"
    aria-hidden="true"
    class="pointer-events-none fixed inset-0"
    :style="{
      zIndex: Z_INDEX.grain,
      backgroundImage: `url(${grainUrl})`,
      backgroundRepeat: 'repeat',
      backgroundSize: '160px 160px',
    }"
  />
</template>
