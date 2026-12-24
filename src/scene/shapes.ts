import { BufferGeometry, Group, Vector3 } from 'three'
import { clamp, mix, ramp } from '../timeline.ts'
import { attribute, model, wire, type Kind, type Surfaces } from './materials.ts'
import type { Library } from './geometry.ts'

// The three tiers are stored in construction order. Projecting them onto
// nested square rails gives the swept eaves room to open out of the lantern.
export function pagoda(lib: Library, paint: Surfaces) {
  const group = new Group()
  for (const part of [...lib.parts.temple,...lib.parts.windows,...lib.parts.spire]) {
    const geo=model(part)
    const start=new Float32Array(part.position.length)
    const phase=new Float32Array(part.position.length/3*4)
    for(let i=0;i<part.index.length;i++) {
      const j=part.index[i], x=part.position[3*j],y=part.position[3*j+1],z=part.position[3*j+2]
      const tier=Math.floor(i*3/part.index.length)
      const r=Math.max(Math.abs(x),Math.abs(z),.0001)
      const rail=[-.7576,.7,.8][tier]
      const kind=part.material
      const level=kind==='tile' ? rail : kind==='gilt' ? 1.08 :
        kind==='foundation' ? -1.06 : (y-.1)*.77
      const radius=(kind==='tile' ? .635 : kind==='gilt' ? 0 : kind==='foundation' ? .43 : .31) / r
      phase[j*4]=kind==='gilt'?1:tier/2
      start[3*j]=x*radius
      start[3*j+1]=level
      start[3*j+2]=z*radius
    }
    attribute(geo,'aTarget',start)
    attribute(geo,'aData',phase,4)
    const mesh=paint.mesh(wire(geo),part.material as Kind,'EAVES')
    mesh.name=part.name
    group.add(mesh)
  }
  return group
}

const forkEnds=[
  [1.38,-.39,-.18],[1.65,.38,-.78],[1.05,.55,-.32],
  [.65,1.34,-.43],[-.35,.91,-.25],[-1.2,.57,-.64],[-1.46,-.25,.08],
]

function fork(k:number,t:number) {
  const [x,y,z]=forkEnds[k]
  const f=Math.sin(Math.PI*t)
  const bend=f*(.086*Math.sin(13*t+k*1.37)+.046*Math.sin(32*t+k))
  return new Vector3(
    mix(-.036,x,t)+bend+f*.21,
    mix(-.98,y,t)+.43*f+.48*bend,
    mix(.38,z,t)+f*.149*Math.cos(8*t+k)
  )
}

function vein(points: Float32Array, k:number, t:number) {
  const i=Math.min(47,Math.floor(t*48))
  const start=(k*49+i)*3
  return new Vector3().fromArray(points,start).lerp(new Vector3().fromArray(points,start+3),48*t-i)
}

// One of each set of six ribs is a branch, then the central vein of a lobe.
// The other five are initially collapsed onto it. All end on their original
// bamboo rings, including the bindings and inner struts.
export function flowering(lib:Library,paint:Surfaces) {
  const group=new Group()
  const source=lib.parts.blade[0]
  const sheet=model(source)
  const parameters=source.parameters!
  const collapsed=new Float32Array(source.position.length)
  for(let i=0;i<collapsed.length/3;++i) {
    const t=parameters[i*4], angle=parameters[i*4+3]
    const k=Math.min(6,Math.floor(angle*7+.00006))
    fork(k,t).toArray(collapsed,i*3)
  }
  attribute(sheet,'aAxis',collapsed)
  const blade=paint.mesh(wire(sheet),'leaf','BLADE')
  blade.name='Acer · Washi'
  group.add(blade)
  const bamboo=lib.parts.ribs[0]
  const ribs=model(bamboo)
  const curve=new Float32Array(bamboo.position.length)
  const before=new Float32Array(curve.length)
  const uv=new Float32Array(curve.length/3*4)
  for(let i=0;i<curve.length/3;i++) {
    const spoke=(Math.floor(i/112)+42-7)%42
    const k=Math.floor(spoke/6)
    const ring=Math.floor(i%112/7)
    const t=clamp(ring<12 ? ring/11 : [1,1,0,.35][ring-12])
    const axis=vein(lib.tables.veins,k,t)
    axis.z+=.006
    axis.toArray(curve,i*3)
    fork(k,t).toArray(before,i*3)
    uv[4*i]=t
    uv[4*i+1]=(spoke%6===3&&ring<12)?1:0
  }
  attribute(ribs,'aTarget',curve)
  attribute(ribs,'aAxis',before)
  attribute(ribs,'aData',uv,4)
  const reed=paint.mesh(wire(ribs),'ribs','RIBS')
  reed.name='Bamboo · Seven fans'
  group.add(reed)
  const dew=new Group()
  for (const part of lib.parts.dew) {
    const geometry=model(part)
    geometry.computeBoundingBox()
    const center=geometry.boundingBox!.getCenter(new Vector3())
    geometry.translate(-center.x,-center.y,-center.z)
    const drop=paint.mesh(wire(geometry),'water')
    drop.name=part.name
    drop.position.copy(center)
    dew.add(drop)
  }
  const shaft=paint.group(lib.parts.shaft,true)
  const crown=new Group()
  crown.add(shaft)
  shaft.position.z=-.495
  crown.position.z=.495
  group.add(dew,crown)
  return {group,blade,dew,crown}
}

// A tapered moving shoot links the near branch to the petiole. Its bark
// narrows and curls into the stem as the camera moves to the leaf.
export function shoot(paint:Surfaces) {
  const vertices:number[]=[], targets:number[]=[], index:number[]=[]
  const sides=10
  for(let j=0;j<=36;j++) {
    const t=j/36
    const kink=ramp(0,1,t)*Math.sin(14*t)*.063
    for(let i=0;i<sides;i++) {
      const theta=Math.PI*2*i/sides
      const r1=.055+.147*t, r2=.012*(1-.49*t)
      vertices.push(-.036+t*1.74+r1*Math.cos(theta)+kink,-.98-t*1.14+.12*Math.sin(8*t),.38+r1*Math.sin(theta)+t*.75)
      targets.push(-.036+.21*t+r2*Math.cos(theta)-.37*Math.sin(t*1.75),-.98-.99*t-.095*Math.sin(t*5.),.38+r2*Math.sin(theta)+.16*t)
      if(j>0) {
        const a=j*sides+i, b=j*sides+(i+1)%sides
        index.push(a,b,a-sides,b,b-sides,a-sides)
      }
    }
  }
  const geometry=new BufferGeometry()
  attribute(geometry,'position',new Float32Array(vertices))
  attribute(geometry,'aTarget',new Float32Array(targets))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  return paint.mesh(wire(geometry),'limb','WOOD')
}
