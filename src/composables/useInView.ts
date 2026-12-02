import { onBeforeUnmount, onMounted, ref, type Ref } from 'vue'

export function useInView(target: Ref<HTMLElement | null>, options?: { threshold?: number; immediate?: boolean }) {
  const reducedMotion = ref(false)
  const entered = ref(Boolean(options?.immediate))
  let observer: IntersectionObserver | null = null

  onMounted(() => {
    reducedMotion.value = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reducedMotion.value || options?.immediate) {
      entered.value = true
      return
    }
    if (!target.value) return
    observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entered.value = true
            observer?.disconnect()
            observer = null
            break
          }
        }
      },
      { threshold: options?.threshold ?? 0.14 },
    )
    observer.observe(target.value)
  })

  onBeforeUnmount(() => {
    observer?.disconnect()
    observer = null
  })

  return { entered, reducedMotion }
}
