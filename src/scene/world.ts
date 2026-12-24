import {
  BackSide, BoxGeometry, Euler, Group, Mesh, Quaternion,
  Scene, ShaderMaterial, SphereGeometry, Vector3,
} from 'three'
import type { Library } from './geometry.ts'
import { Surfaces, wire } from './materials.ts'
import { flowering, pagoda, shoot } from './shapes.ts'
import { fallenLeaves, forest, mapleTree, wind } from './nature.ts'
import { clamp, mix, ramp, type Frame } from '../timeline.ts'
import skySource from './glsl/sky.frag?raw'

export function buildWorld(lib:Library,paint:Surfaces,small:boolean) {
  const scene=new Scene()
  const horizon=new Group()
  const stage=new Group()
  const u=paint.uniforms
  const sky=new Mesh(new SphereGeometry(86,28,18),new ShaderMaterial({
    uniforms:u, side:BackSide, depthWrite:false,
    vertexShader:'varying vec3 dir; void main(){vec4 p=modelMatrix*vec4(position,1.); dir=p.xyz-cameraPosition; gl_Position=projectionMatrix*viewMatrix*p;}',
    fragmentShader:skySource,
  }))
  sky.renderOrder=-5
  const moon=paint.mesh(wire(new SphereGeometry(.83,48,32)),'moon')
  const hills=forest(paint,small)
  horizon.add(sky,moon,hills)
  scene.add(horizon,stage)
  const house=new Group()
  const lamp=paint.group(lib.parts.andon,true,'JOINERY')
  const temple=pagoda(lib,paint)
  house.add(lamp,temple)
  const room=new Group()
  const left=paint.group(lib.parts.screen,true)
  const right=paint.group(lib.parts.screen,true)
  left.rotation.y=.18
  right.rotation.y=-.48
  room.add(left,right)
  const deck=new Group()
  const board=wire(new BoxGeometry(18,.104,.527))
  for(let i=0;i<13;i++){
    const plank=paint.mesh(board,'floor')
    plank.position.set(-1.1,-1.3815,-2.31+i*.534)
    deck.add(plank)
  }
  const sill=paint.mesh(wire(new BoxGeometry(15,.12,.15)),'lacquer')
  sill.position.set(-1,-1.266,-1.91)
  deck.add(sill)
  deck.add(fallenLeaves(lib,paint,58,'cedar'))
  room.add(deck)
  const tree=mapleTree(lib,paint,small)
  const drift=wind(lib,paint)
  const blade=flowering(lib,paint)
  const stem=shoot(paint)
  blade.group.add(stem)
  const garden=new Group()
  const stone=paint.group([...lib.parts.stone,...lib.parts.cap],true)
  const oil=paint.group(lib.parts.oil,true)
  const flame=paint.group(lib.parts.flame,true)
  const paths=paint.group(lib.parts.path,true)
  const shrubs=paint.group([...lib.parts.shrub,...lib.parts.fern],true)
  const splitBamboo=paint.group(lib.parts.fence,true)
  garden.add(stone,oil,flame,paths,shrubs,splitBamboo,fallenLeaves(lib,paint,190,'garden'))
  stage.add(room,house,tree,blade.group,garden,drift.group)
  const pose=new Quaternion()
  const rest=new Quaternion().setFromEuler(new Euler(-.84,-.28,.12,'YXZ'))
  const lampWorld=new Vector3(), ember=new Vector3()
  const point=new Vector3()
  const bright=new Vector3(-.076,.407,.06)
  const base=new Vector3()
  const q=new Vector3(1,1,1)
  const sourceRoot=new Vector3(-.036,-.98,.38)
  const targetRoot=new Vector3(0,0,.506)

  function update(f:Frame,time:number,portrait:boolean,aspect:number) {
    const {p,roof:r,approach:a,unfold:b,fan:h,settle:s,garden:g,night:d}=f
    const close=ramp(.328,.46,p)
    const turn=ramp(.29,.453,p)
    stage.scale.setScalar(portrait ? mix(.97,.79,s):1)
    moon.position.set(mix(-2.4,4.0,r)-a*4.7, .36+.58*r+2.4*g, -27)
    moon.scale.setScalar(.92+.24*r)
    u.uMoon.value.copy(moon.position)
    hills.position.set(-.18-.9*r+.49*a,-.06+.27*r-.24*a+.68*g,0)
    house.visible=a<1||g>.04
    lamp.visible=r<1
    temple.visible=r>0
    house.rotation.y=-.54+.17*f.drift-.305*r+.38*turn+.115*a
    const stay=mix(1,1.23,r)+.08*close
    house.scale.set(stay+.245*r,stay,stay+.245*r)
    house.position.set(-1.85*a-2.4*g,-.054-.41*r-1.28*a-1.3*g,-.12+.46*f.drift-.51*r-13.5*a-6.8*g)
    if(g>.04) house.position.y+=1.85*g
    const lift=ramp(.177,.293,p)
    room.visible=lift<1
    const edge=Math.min(3.55,Math.max(1.94,aspect*1.68))
    right.position.set(edge+6.1*lift,1.547,-1.37-.5*f.drift)
    left.position.set(-Math.max(3.82,aspect*3.14)-6.1*lift,1.547,-1.23-f.drift)
    deck.position.set(0,-3.25*lift,-.1-1.18*lift)
    room.position.y=house.position.y
    const sweep=ramp(.404,.66,p)
    tree.position.set(
      (portrait?1.62:2.27)+.57*r-1.57*sweep+1.26*g,
      .82+1.48*r+.95*sweep-1.37*g,
      -1.83+2.69*r-4.84*sweep-.64*g
    )
    tree.rotation.set(.05-.14*r,.12-.3*turn,.11-.35*r+.62*sweep)
    tree.scale.set(-2.23-.35*r,2.23+.21*r,1.97)
    drift.move(time,p)
    drift.group.position.y=-.12*r+.41*a
    // Bring a fork forward from the canopy, then open it in place.
    const appear=ramp(.395,.534,p)
    blade.group.visible=appear>0
    blade.blade.visible=b>.002
    blade.crown.visible=h>.02
    blade.crown.scale.setScalar(ramp(.045,.84,h))
    stem.visible=h<.97
    stem.scale.setScalar(Math.max(.0001,1.-ramp(.09,.94,h)))
    stem.position.copy(sourceRoot).multiplyScalar(1.-stem.scale.x)
    blade.dew.visible=b>.5&&h<.45
    blade.dew.children.forEach((drop,i)=>{
      const size=ramp(.52+i*.015,.965,b)*(1-ramp(.025,.42,h))
      drop.scale.setScalar(Math.max(size,.0001))
    })
    const open=mix(.52,1.23,appear)+.087*f.linger
    const scale=mix(mix(open,1.025,h),.599,s)
    blade.group.scale.setScalar(scale)
    pose.setFromEuler(new Euler(.12-.21*f.linger+.09*h,-.41*(1.-b)+.17*f.linger-.13*h,.44*(1.-b)-.14*b-.13*f.linger+.43*h))
    blade.group.quaternion.copy(pose).slerp(rest,s)
    // Compensate the shifting root while the star of veins becomes a circle.
    const anchor=ramp(.0,1.,h)
    base.copy(sourceRoot).lerp(targetRoot,h).multiplyScalar(-scale).applyQuaternion(blade.group.quaternion)
    point.set(2.89*(1-appear),-2.21*(1.-appear)+.17*b,-.99*(1.-appear)+.28*b)
    q.set(.02,-.64,.46)
    point.lerp(q.add(base),4*anchor*(1-anchor)*.49)
    point.lerp(new Vector3(-1.14,-.70,.44),s)
    blade.group.position.copy(point)
    garden.visible=g>.001
    garden.position.set(.73+.57*(1.-g),-.08-3.54*(1.-g),-.53-6.15*(1.-g))
    garden.rotation.y=.11+.26*(1.-g)
    flame.scale.set(1,1+.009*Math.sin(time*4.),1)
    garden.scale.setScalar(.986+.014*d)
    stage.updateMatrixWorld(true)
    lampWorld.set(0,0,0).applyMatrix4(house.matrixWorld)
    ember.copy(bright).applyMatrix4(garden.matrixWorld)
    u.uWarm.value.copy(lampWorld).lerp(ember,clamp(g))
  }
  return {scene,horizon,stage,update}
}
