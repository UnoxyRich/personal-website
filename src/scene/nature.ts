import {
  BufferGeometry, Group, InstancedMesh, Matrix4, Object3D,
  Vector3,
} from 'three'
import { attribute, model, wire, type Surfaces } from './materials.ts'
import type { Library } from './geometry.ts'

export function randomStream(seed:number) {
  return () => {
    seed=(Math.imul(1664525,seed)+1013904223)>>>0
    return seed/4294967296
  }
}

function geometry(coords:number[],indices:number[]) {
  const mesh=attribute(new BufferGeometry(),'position',new Float32Array(coords))
  mesh.setIndex(indices)
  mesh.computeVertexNormals()
  return mesh
}

function evergreen(seed:number) {
  const rng=randomStream(seed)
  const coords:number[]=[], indices:number[]=[]
  const sides=6, twist=rng()*Math.PI
  for(let layer=0;layer<5;layer++) {
    const y=layer*.161
    const r=(.185+.05*rng())*(1.-layer*.157)
    const i=coords.length/3
    coords.push(.01*(rng()-.5),y+.335+(1-layer/4)*.12,0)
    for(let j=0;j<sides;j++) {
      const theta=Math.PI*2*j/sides+twist+layer*1.7
      const b=r*(.64+.66*rng())
      coords.push(Math.cos(theta)*b,y+rng()*.188,Math.sin(theta)*b)
      indices.push(i,i+1+(j+1)%sides,i+1+j)
    }
  }
  return geometry(coords,indices)
}

function ridge(x:number, layer:number) {
  const t=x/(1+layer*.34)
  return (-2.38+layer*.82)+(.59+.27*layer)*(
    .64*Math.sin(1.42*layer+t*.79)+.612*Math.sin(t*.46+layer*2.53)+.45*Math.sin(t*.97+1.86*layer)+
    .14*Math.sin(t*3.81+layer)+.061*Math.sin(t*9.36)+.049*Math.sin(t*18.87+layer)
  )
}

export function forest(paint:Surfaces,small:boolean) {
  const scene=new Group()
  const rng=randomStream(715)
  const cursor=new Object3D()
  const coords:number[]=[],idx:number[]=[]
  const levels=[-4.9,-9,-15.7,-26,-41]
  const varieties=Array.from({length:6},(_,k)=>evergreen(k*142+61))
  levels.forEach((z,l)=>{
    const span=18+l*8
    const sample=small?140:245
    const trees=small?197:404
    const pines=new InstancedMesh(varieties[l],paint.material('pine'),trees)
    pines.name='Cedar ridge '+l
    const start=coords.length/3
    for(let j=0;j<=6;j++) {
      for(let i=0;i<=sample;i++) {
        const x=span*(i/sample*2-1)
        const f=j/6
        const y=ridge(x,l)-8.*(1.-f)*(1.-f)-.21*rng()
        coords.push(x,y,z+(1.-f)*3.6+.44*rng())
        if(i>0 && j>0) {
          const a=start+j*(sample+1)+i, b=a-sample-1
          idx.push(a,a-1,b,b,b-1,a-1)
        }
      }
    }
    for(let i=0;i<trees;i++) {
      const x=span*(rng()*2-1)
      const h=(.37+rng()*.61+.23*Math.sin(x*6.3))*(1+.22*l)
      cursor.position.set(x,ridge(x,l)-.32-.54*rng(),z+rng()*.82)
      cursor.rotation.set(0,6.28*rng(),(rng()-.5)*.23)
      cursor.scale.set(h*(.79+rng()),h*1.14,h)
      cursor.updateMatrix()
      pines.setMatrixAt(i,cursor.matrix)
    }
    scene.add(pines)
  })
  scene.add(paint.mesh(wire(geometry(coords,idx)),'ridge'))
  return scene
}

export function mapleTree(lib:Library,paint:Surfaces,small:boolean) {
  const tree=new Group()
  tree.add(paint.group(lib.parts.bough,true),paint.group(lib.parts.twigs))
  const species:Matrix4[][]=lib.parts.canopy.map(()=>[])
  const rows=lib.tables.maples
  const rng=randomStream(707)
  const step=small?3:2
  for(let i=0;i<rows.length;i+=13*step) {
    const j=Math.round(rows[i])
    const m=new Matrix4().set(
      rows[i+1],rows[i+2],rows[i+3],rows[i+4],
      rows[i+5],rows[i+6],rows[i+7],rows[i+8],
      rows[i+9],rows[i+10],rows[i+11],rows[i+12],
      0,0,0,1
    )
    const f=1.16+.65*rng()
    m.scale(new Vector3(f,f,f))
    species[j].push(m)
  }
  lib.parts.canopy.forEach((part,j)=>{
    const data=species[j]
    if(!data.length) return
    const mesh=new InstancedMesh(wire(model(part)),paint.material('foliage'),data.length)
    mesh.name='Acer palmatum · '+part.name
    data.forEach((m,i)=>mesh.setMatrixAt(i,m))
    tree.add(mesh)
  })
  return tree
}

export function fallenLeaves(lib:Library,paint:Surfaces,number:number,bed:'cedar'|'garden') {
  const rng=randomStream(bed==='cedar'?767:551)
  const mesh=new InstancedMesh(wire(model(lib.parts.canopy[6])),paint.material('petal'),number)
  const dummy=new Object3D()
  for(let i=0;i<number;i++) {
    let x=(rng()-.5)*7,z=(rng()-.5)*4.2
    if(i%3===0) { x=.98+rng()*.94; z=rng()*1.4-.18 }
    if(Math.abs(x)<.7&&Math.abs(z)<.72) z+=1.41
    dummy.rotation.set(-1.52+rng()*.23,0,rng()*6.28)
    dummy.scale.setScalar(1.85+rng()*2.4)
    dummy.position.set(x,bed==='garden'?-1.32:-1.299,z)
    dummy.updateMatrix()
    mesh.setMatrixAt(i,dummy.matrix)
  }
  return mesh
}

export function wind(lib:Library,paint:Surfaces) {
  const group=new Group()
  const rng=randomStream(11)
  const models=lib.parts.canopy.map(p=>wire(model(p)))
  const units=Array.from({length:33},(_,i)=>{
    const geo=models[i%models.length]
    const maple=paint.mesh(geo,'petal')
    const scale=1.35+rng()*2.26
    maple.scale.setScalar(scale)
    group.add(maple)
    return {maple, phase:rng(), x:rng()*10-6.2, z:rng()*7.5-5, speed:rng()*.4+.32}
  })
  function move(t:number,wind:number) {
    for(const {maple,phase,x,z,speed} of units) {
      const a=phase*44.22+t*speed+wind*6.28
      const y=4.6-((phase+t*.034*speed+wind*.68)%1)*9.2
      maple.position.set(x+.53*Math.sin(a)+y*.21,y,z+Math.cos(a*.37)*.31)
      maple.rotation.set(Math.sin(a),1.6*Math.cos(a*.86),a*.65)
    }
  }
  return {group,move}
}
