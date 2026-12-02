import { onBeforeUnmount, onMounted, ref } from 'vue'
import Lenis from 'lenis'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'

gsap.registerPlugin(ScrollTrigger)

export function useLenisScroll(sectionIds: string[]) {
  const activeId = ref(sectionIds[0] ?? 'hero')
  const activeIndex = ref(0)
  const scrollProgress = ref(0)

  let lenis: Lenis | null = null
  let tickerFn: ((time: number) => void) | null = null
  let triggers: ScrollTrigger[] = []

  function scrollTo(target: string | number) {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (typeof target === 'string') {
      const el = document.querySelector<HTMLElement>(target)
      if (!el) return
      if (lenis && !reduce) {
        lenis.scrollTo(el, { offset: -56, duration: 1.15 })
      } else {
        el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' })
      }
      return
    }
    if (lenis && !reduce) {
      lenis.scrollTo(target, { duration: 1.15 })
    } else {
      window.scrollTo({ top: target, behavior: reduce ? 'auto' : 'smooth' })
    }
  }

  onMounted(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    if (!reduce) {
      lenis = new Lenis({
        duration: 1.12,
        easing: (t) => (t === 1 ? 1 : 1 - Math.pow(2, -10 * t)),
        smoothWheel: true,
        wheelMultiplier: 0.95,
      })

      lenis.on('scroll', ScrollTrigger.update)

      tickerFn = (time: number) => {
        lenis?.raf(time * 1000)
      }
      gsap.ticker.add(tickerFn)
      gsap.ticker.lagSmoothing(0)
    }

    triggers.push(
      ScrollTrigger.create({
        start: 0,
        end: 'max',
        onUpdate: (self) => {
          scrollProgress.value = self.progress
        },
      }),
    )

    sectionIds.forEach((id, idx) => {
      const el = document.getElementById(id)
      if (!el) return
      triggers.push(
        ScrollTrigger.create({
          trigger: el,
          start: 'top 48%',
          end: 'bottom 48%',
          onEnter: () => {
            activeId.value = id
            activeIndex.value = idx
          },
          onEnterBack: () => {
            activeId.value = id
            activeIndex.value = idx
          },
        }),
      )
    })

    if (window.location.hash) {
      const hashEl = document.querySelector<HTMLElement>(window.location.hash)
      if (hashEl) {
        setTimeout(() => scrollTo(window.location.hash), 80)
      }
    }
  })

  onBeforeUnmount(() => {
    triggers.forEach((tr) => tr.kill())
    triggers = []
    if (tickerFn) {
      gsap.ticker.remove(tickerFn)
      tickerFn = null
    }
    if (lenis) {
      lenis.destroy()
      lenis = null
    }
  })

  return {
    activeId,
    activeIndex,
    scrollProgress,
    scrollTo,
  }
}
