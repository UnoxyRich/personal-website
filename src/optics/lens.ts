import { Group, Mesh, ShaderMaterial } from 'three'
import { Part, TAU } from './lathe.ts'
import { coatings } from './materials.ts'

const enamel = 0, grip = 1, alloy = 2, amber = 3, optical = 4, blade = 5, coated = 6, engraving = 7, ribbed = 8, barrel = 9

// Each drawing starts at the back of a component and returns inside its bore.
// Positions in this table give the depth of each separate piece on the barrel.
export function makeLens(sides = 120) {
  const root = new Group()
  const solid = coatings(false)
  const glass = coatings(true, solid.uniforms)
  const parts: { mesh: Mesh, z: number, gap: number }[] = []
  function part(name: string, shape: Part, z: number, gap: number, material: ShaderMaterial = solid) {
    const mesh = new Mesh(shape.geometry(), material)
    mesh.name = name
    parts.push({ mesh, z, gap })
    root.add(mesh)
  }
  // Bayonet, stepped aluminum housing and rubber focusing sleeve.
  const body = new Part(sides)
    .band(.65,.37,-.55,-.44,alloy)
    .band(.68,.49,-.47,-.41,enamel)
    .band(.74,.57,-.43,-.395,alloy)
    .band(.755,.59,-.4,-.29,barrel)
    .turn([[.75,-.35],[.855,-.239],[.855,-.15],[.79,-.1],[.68,-.25],[.75,-.35]],enamel)
    .band(.864,.71,-.234,-.197,amber)
    .band(.875,.704,-.18,-.083,barrel)
    .band(.89,.68,-.084,-.044,alloy)
    .band(.92,.67,-.044,.005,enamel)
    .band(.938,.66,.002,.34,grip,.015)
    .band(.923,.665,.34,.397,enamel)
    .band(.917,.714,.397,.412,alloy,.003)
    .band(.902,.715,.409,.467,enamel)
    .band(.857,.654,.426,.492,alloy)
    .band(.785,.637,.49,.514,grip)
    .band(.672,.581,.375,.491,enamel)
    .band(.584,.422,-.433,.38,ribbed)
    .band(.435,.15,.204,.313,enamel)
    .turn([[.425,.305],[.34,.341],[0,.352]],optical)
    .studs(8,0,.821,.493,.022,enamel)
  for (let j = 0; j < 6; j++) {
    body.turn([[.866,.437],[.867,.46],[.846,.464]],amber,8,0,0,j*TAU/6,.35)
  }
  part('Housing',body,-.48,-1.69)

  const iris = new Part(sides)
    .band(.758,.705,-.075,.285,barrel)
    .band(.76,.714,.189,.201,alloy,.003)
    .band(.83,.632,-.051,.044,enamel)
    .band(.837,.78,-.034,.018,amber,.005)
    .band(.814,.65,.03,.062,alloy)
    .band(.752,.643,.057,.068,enamel)
    .band(.653,.623,.036,.08,alloy)
    .band(.643,.215,-.014,.035,blade,.002)
    .studs(10,.1,.777,.062,.018,enamel)
  for (let i=0;i<9;i++) {
    iris.turn([[.691,.068],[.691,.072],[.672,.072]],amber,6,0,0,i*TAU/9,.12)
  }
  part('Iris',iris,.1,-.87)

  const flint = new Part(sides)
    .turn([[.67,-.043],[.687,-.029],[.687,.029],[.67,.042],[.647,.041],[.647,-.043],[.67,-.043]],alloy)
    .band(.692,.684,-.017,.004,enamel,.002)
  part('Flint rim',flint,.265,-.17)
  const element = new Part(sides).turn([[0,-.085],[.48,-.059],[.657,-.022],[.657,.021],[.52,.042],[.36,.064],[0,.08]],coated)
  part('Flint glass',element,.265,-.17,glass)

  const mount = new Part(sides)
    .band(.892,.841,.027,.251,enamel)
    .band(.90,.847,.129,.166,grip)
    .band(.963,.76,-.073,.059,amber,.012)
    .band(.958,.834,.059,.073,alloy,.005)
    .band(.89,.753,.055,.079,enamel)
    .band(.786,.728,.072,.089,alloy)
    .band(.964,.953,-.025,.003,enamel,.002)
    .studs(6,.56,.928,.073,.019,enamel)
  part('Mount',mount,.455,.53)

  const crown = new Part(sides)
    .band(.826,.739,-.085,.074,enamel)
    .band(.837,.811,-.04,.021,ribbed)
    .band(.824,.742,.073,.102,alloy)
    .band(.8,.708,.092,.142,enamel)
    .band(.756,.702,.132,.153,alloy)
    .turn([[.713,.149],[.666,.126],[.625,.118],[.625,-.063],[.713,.149]],ribbed)
    .turn([[.628,.105],[.545,.136],[.44,.16],[.31,.181],[0,.195]],optical)
    .turn([[0,-.078],[.648,-.052]],optical)
  part('Objective',crown,.633,1.09)

  const front = new Part(sides)
    .band(1.009,.847,-.129,.044,grip,.013)
    .band(1.003,.84,.042,.062,amber,.005)
    .band(1.0,.835,.058,.151,enamel)
    .band(.99,.828,.15,.188,alloy)
    .band(.983,.803,.169,.212,enamel)
    .band(.962,.812,.208,.216,engraving,.002)
    .band(.808,.785,.153,.216,alloy,.005)
    .band(.79,.752,.079,.2,ribbed)
    .band(.762,.726,.026,.116,enamel)
    .band(.741,.704,.025,.065,amber)
  part('Face',front,.798,1.815)

  function setSpread(amount: number) {
    for (const { mesh, z, gap } of parts) mesh.position.z = z + gap * amount
  }
  setSpread(1)
  return { root, uniforms: solid.uniforms, setSpread }
}
