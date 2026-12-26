import { CanvasTexture, DoubleSide, ShaderMaterial } from 'three'
import { TAU } from './lathe.ts'
import metal from './metal.frag?raw'

// Draw the inscriptions once. This is a small alpha map, shared by all parts.
function inscriptions() {
  const source = document.createElement('canvas')
  source.width = source.height = 1024
  const ctx = source.getContext('2d')!
  ctx.translate(512, 512)
  ctx.fillStyle = '#fff'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  function arc(text: string, center: number, size: number, pitch: number, reverse = false) {
    ctx.save()
    const sign = reverse ? -1 : 1
    ctx.rotate(center - (text.length - 1) * pitch * 0.5 * sign)
    ctx.font = 'bold ' + size + 'px Arial, sans-serif'
    for (const char of text) {
      ctx.save()
      ctx.translate(0, -445)
      if (reverse) ctx.rotate(Math.PI)
      ctx.fillText(char, 0, 1)
      ctx.restore()
      ctx.rotate(pitch * sign)
    }
    ctx.restore()
  }
  arc('UnoxyRich', 0, 44, 0.077)
  arc('35 mm   1 : 1.4', Math.PI, 33, 0.066, true)
  arc('Ø 7 7', Math.PI * 0.5, 29, 0.053)
  arc('ASPH.', -Math.PI * 0.5, 28, 0.06)
  for (let i = 0; i < 72; i++) {
    if (Math.abs(Math.sin((i * TAU) / 72)) > 0.54 && Math.abs(Math.cos((i * TAU) / 72)) > 0.26)
      ctx.fillRect(-2, -463, 4, i % 3 ? 10 : 20)
    ctx.rotate(TAU / 72)
  }
  const tex = new CanvasTexture(source)
  tex.anisotropy = 4
  return tex
}

export function coatings(
  transparent: boolean,
  uniforms: ShaderMaterial['uniforms'] = {
    ink: { value: inscriptions() },
    viewport: { value: 1 },
    split: { value: 1 },
  },
) {
  return new ShaderMaterial({
    uniforms,
    transparent,
    depthWrite: !transparent,
    side: DoubleSide,
    forceSinglePass: true,
    vertexShader: `
      attribute vec3 machining;
      varying vec3 p, n, eye, spec;
      void main(){
        vec4 pos = modelViewMatrix * vec4(position,1.);
        p = position;
        n = normalMatrix * normal;
        eye = -pos.xyz;
        spec = machining;
        gl_Position = projectionMatrix * pos;
      }`,
    fragmentShader: metal,
  })
}
