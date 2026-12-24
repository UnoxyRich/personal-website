import {
  DepthTexture, LinearFilter, Matrix4, Mesh, OrthographicCamera, PerspectiveCamera,
  PlaneGeometry, Scene, ShaderMaterial, Vector2, Vector3, WebGLRenderer, WebGLRenderTarget,
} from 'three'
import { type Library } from './geometry.ts'
import { globals, Surfaces } from './materials.ts'
import { buildWorld } from './world.ts'
import { mix, ramp, type Frame } from '../timeline.ts'
import postVertex from './glsl/post.vert?raw'
import glowShader from './glsl/glow.frag?raw'
import gradeShader from './glsl/post.frag?raw'
import mistShader from './glsl/mist.frag?raw'

function buffer(size=8, depth=false) {
  const target = new WebGLRenderTarget(size,size,{depthBuffer:depth,minFilter:LinearFilter,magFilter:LinearFilter})
  if(depth) target.depthTexture=new DepthTexture(size,size)
  return target
}

export class Theatre {
  private renderer=new WebGLRenderer({antialias:false,alpha:false,powerPreference:'high-performance'})
  private lens=new PerspectiveCamera(30.5,1,.12,110)
  private sun=new OrthographicCamera(-5.2,5.2,5.2,-5.2,.3,24)
  private uniforms=globals()
  private film=buffer(8,true)
  private first=buffer()
  private mist=buffer()
  private scatter:ShaderMaterial
  private second=buffer()
  private shadow=buffer(1536,true)
  private flat=new OrthographicCamera(-1,1,1,-1,0,1)
  private frame=new Scene()
  private screen: Mesh<PlaneGeometry,ShaderMaterial>
  private bloom:ShaderMaterial
  private finish:ShaderMaterial
  private world:ReturnType<typeof buildWorld>
  private compact:boolean
  private width=0
  private height=0
  private portrait=false
  private detail=1
  private slowFrames=0

  constructor(container:HTMLElement,lib:Library) {
    this.renderer.debug.onShaderError = (gl,program,vertex,fragment) => {
      throw new Error([gl.getProgramInfoLog(program),gl.getShaderInfoLog(vertex),gl.getShaderInfoLog(fragment)].filter(Boolean).join('\n') || 'Unable to link a Koyo shader')
    }
    this.compact=matchMedia('(pointer: coarse)').matches||navigator.hardwareConcurrency<=4
    if(this.compact) this.shadow.setSize(1024,1024)
    container.append(this.renderer.domElement)
    this.world=buildWorld(lib,new Surfaces(this.uniforms),this.compact)
    this.sun.position.set(-5.6,8.5,-3.1)
    this.sun.lookAt(0,0,0)
    this.sun.updateMatrixWorld()
    this.uniforms.uShadowMatrix.value.multiplyMatrices(this.sun.projectionMatrix,this.sun.matrixWorldInverse)
    this.bloom=new ShaderMaterial({
      vertexShader:postVertex,fragmentShader:glowShader,depthTest:false,depthWrite:false,
      uniforms:{uSource:{value:this.film.texture},uStep:{value:new Vector2()}},
    })
    this.scatter=new ShaderMaterial({
      vertexShader:postVertex,fragmentShader:mistShader,depthTest:false,depthWrite:false,
      uniforms:{
        ...this.uniforms, uDepth:{value:this.film.depthTexture},
        uRay:{value:new Matrix4()},uOrigin:{value:new Vector3()},
      },
    })
    this.finish=new ShaderMaterial({
      vertexShader:postVertex,fragmentShader:gradeShader,depthTest:false,depthWrite:false,
      uniforms:{
        ...this.uniforms,
        uMist:{value:this.mist.texture},uSource:{value:this.film.texture}, uDepth:{value:this.film.depthTexture}, uGlow:{value:this.second.texture},
        uSize:{value:new Vector2()},uFocus:{value:new Vector2()},uPortrait:{value:0},uText:{value:0},
      },
    })
    this.screen=new Mesh(new PlaneGeometry(2,2),this.finish)
    this.screen.frustumCulled=false
    this.frame.add(this.screen)
  }
  // Only reduce internal resolution after sustained missed frames. A brief
  // stall or returning to a background tab should never change the picture.
  measure(seconds:number) {
    if(this.detail<.7) return
    this.slowFrames=Math.max(0,this.slowFrames+(seconds>.030?1:-2))
    if(this.slowFrames<44)return
    this.slowFrames=0
    this.detail*=.81
    this.shadow.setSize(this.compact?768:1024,this.compact?768:1024)
    this.resize(this.width,this.height,this.portrait)
  }
  resize(width:number,height:number,portrait:boolean) {
    if(!width||!height)return
    this.width=width
    this.height=height
    this.portrait=portrait
    const budget=this.compact ? 1280000 : 3250000
    const ratio=this.detail*Math.min(Math.max(1.3,devicePixelRatio),2,Math.sqrt(budget/(width*height)))
    const w=Math.round(width*ratio),h=Math.round(height*ratio)
    this.uniforms.uRatio.value=ratio
    this.renderer.setSize(w,h,false)
    this.film.setSize(w,h)
    this.mist.setSize(Math.ceil(w/4),Math.ceil(h/4))
    this.first.setSize(Math.ceil(w/5),Math.ceil(h/5))
    this.second.setSize(this.first.width,this.first.height)
    this.finish.uniforms.uSize.value.set(w,h)
    this.finish.uniforms.uPortrait.value=Number(portrait)
  }
  draw(f:Frame,light:number,time:number,mouseX:number,mouseY:number) {
    const u=this.uniforms
    u.uTime.value=time
    u.uLight.value=light
    u.uMotion.value.set(f.roof,f.approach,f.unfold,f.fan)
    u.uEvening.value.set(f.garden,f.night,f.linger,f.settle)
    const ratio=this.width/this.height
    const portrait=this.portrait
    const {roof:r,approach:a,settle:s,unfold:b}=f
    // Reserve the left or lower third for each passage, then centre the
    // garden as its last line clears. The lens never changes on a timer.
    const reveal=ramp(.941,1,f.p)
    const x=portrait ? .5+.026*b-.012*reveal : .681-.02*r+.039*b+.024*s-.015*f.night-.115*reveal
    const y=portrait ? .338+.158*reveal : .499+.018*r-.02*b-.052*s+.02*f.night
    const z=8.43-.26*f.drift+.2*r-.075*a-.15*f.night
    const lens=this.lens
    lens.position.set(mouseX*.164+.16*f.drift-.28*r+.3*a-.17*s,.89-.57*r-.24*a+.81*s+.08*mouseY,z)
    lens.lookAt(0,0,0)
    const gardenZoom=mix(Math.min(.947,ratio*.603),Math.min(1,ratio*.81),reveal)
    lens.zoom=portrait ? Math.min(.662,.655*ratio/.453) : mix(Math.min(1,ratio*(.84-.184*b)),gardenZoom,s)
    lens.setViewOffset(this.width,this.height,(.5-x)*this.width,(.5-y)*this.height,this.width,this.height)
    this.finish.uniforms.uFocus.value.set(z-.35+.24*r-.2*b+.53*s,mix(7.5,6.,r)+b*20.1*(1.-s)+s*4.)
    this.finish.uniforms.uText.value=Math.max(...f.copy)
    this.world.update(f,time,portrait,ratio)
    const renderer=this.renderer
    const {scene,horizon}=this.world
    u.uShadowPass.value=true
    u.uShadow.value=null
    horizon.visible=false
    renderer.setRenderTarget(this.shadow)
    renderer.render(scene,this.sun)
    horizon.visible=true
    u.uShadowPass.value=false
    u.uShadow.value=this.shadow.depthTexture
    renderer.setRenderTarget(this.film)
    renderer.render(scene,lens)
    this.screen.material=this.scatter
    this.scatter.uniforms.uRay.value.multiplyMatrices(lens.matrixWorld,lens.projectionMatrixInverse)
    this.scatter.uniforms.uOrigin.value.copy(lens.position)
    renderer.setRenderTarget(this.mist)
    renderer.render(this.frame,this.flat)
    this.screen.material=this.bloom
    this.bloom.uniforms.uSource.value=this.film.texture
    this.bloom.uniforms.uStep.value.set(1.34/this.first.width,0)
    renderer.setRenderTarget(this.first)
    renderer.render(this.frame,this.flat)
    this.bloom.uniforms.uSource.value=this.first.texture
    this.bloom.uniforms.uStep.value.set(0,1.34/this.first.height)
    renderer.setRenderTarget(this.second)
    renderer.render(this.frame,this.flat)
    this.screen.material=this.finish
    renderer.setRenderTarget(null)
    renderer.render(this.frame,this.flat)
  }
}
