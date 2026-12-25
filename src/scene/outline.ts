import {
  CustomBlending,
  DoubleSide,
  OneFactor,
  OneMinusSrcAlphaFactor,
  ShaderMaterial,
  SrcAlphaFactor,
  ZeroFactor,
} from 'three'
import wireFragment from './glsl/wire.frag?raw'

// Keep the signed depth stored in the alpha channel. Both gardens and the
// opening room trace the triangles that generated their actual depth pass.
export const translucent = {
  side: DoubleSide,
  transparent: true,
  depthWrite: false,
  blending: CustomBlending,
  blendSrc: SrcAlphaFactor,
  blendDst: OneMinusSrcAlphaFactor,
  blendSrcAlpha: ZeroFactor,
  blendDstAlpha: OneFactor,
  forceSinglePass: true,
} as const
export function outlines(light: { value: number }, opening = false) {
  return new ShaderMaterial({
    ...translucent,
    wireframe: true,
    uniforms: { uLight: light },
    defines: opening ? { OPENING: 1 } : {},
    vertexShader: `
      varying vec3 site;
      void main(){
        site = position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        gl_Position.z-=.0000027*gl_Position.w;
      }
    `,
    fragmentShader: wireFragment,
  })
}
