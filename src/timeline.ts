// One reversible score for the camera, object shapes, light and typography.
// All values depend on scroll distance. Nothing advances on a timer.
export const clamp = (x: number) => Math.max(0, Math.min(1, x))
export const mix = (a: number,b: number,t: number) => a+(b-a)*t
export function ramp(a: number, b: number, value: number) {
  const t = clamp((value-a)/(b-a))
  return t*t*(3-2*t)
}
export const stops = [0, .388, .641, .919] as const
export const cue = [.145, stops[1], stops[2], stops[3], 1]
export const labels = ['Threshold','Moonrise','Maple','Nightfall'] as const

export function score(p: number, reduced = false) {
  const at = (a:number,b:number) => ramp(a,b,p)
  const passage = (a:number,b:number,c:number,d:number) => at(a,b)*(1-at(c,d))
  const subject = p < .271 ? 0 : p < .511 ? 1 : p < .791 ? 2 : 3
  const copy = [
    1-at(.051,.092),
    passage(.093,.122,.18,.208),
    passage(.324,.361,.428,.459),
    passage(.563,.606,.675,.71),
    passage(.858,.895,.953,.995)
  ]
  const light = at(.008,.115) * (
    1 - passage(.191,.258,.284,.358)
      - passage(.44,.499,.53,.601)
      - passage(.69,.761,.794,.887)
  )
  return {
    p, copy, subject, light,
    drift:reduced ? 0 : at(0,.205),
    roof:at(reduced ? .246 : .185, reduced ? .29 : .349),
    rise:at(.193,.318),
    approach:at(reduced ? .477 : .415, reduced ? .542 : .609),
    unfold:at(reduced ? .497 : .481,reduced ? .539 : .608),
    fan:at(reduced ? .754 : .697, reduced ? .803 : .819),
    settle:at(reduced ? .808 : .786, reduced ? .846 : .892),
    garden:at(reduced ? .803 : .751,reduced ? .846 : .897),
    night:at(.884,1),
    linger:reduced ? 0 : at(.603,.711),
  }
}
export type Frame = ReturnType<typeof score>
