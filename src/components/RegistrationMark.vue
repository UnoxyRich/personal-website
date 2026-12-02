<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    size?: number
    color?: string
  }>(),
  {
    size: 13,
    color: '#14161c',
  },
)
</script>

<template>
  <svg
    :width="props.size"
    :height="props.size"
    viewBox="-8 -8 16 16"
    aria-hidden="true"
    class="pointer-events-none shrink-0"
  >
    <line x1="-6.5" y1="0" x2="6.5" y2="0" :stroke="props.color" stroke-width="0.85" stroke-opacity="0.52" />
    <line x1="0" y1="-6.5" x2="0" y2="6.5" :stroke="props.color" stroke-width="0.85" stroke-opacity="0.52" />
  </svg>
</template>
