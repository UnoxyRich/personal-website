import { Group, Mesh, ShaderMaterial } from 'three'
import { Part, TAU } from './lathe.ts'
import { coatings } from './materials.ts'

const enamel = 0,
  grip = 1,
  alloy = 2,
  amber = 3,
  optical = 4,
  blade = 5,
  coated = 6,
  engraving = 7,
  ribbed = 8,
  barrel = 9

// Each drawing starts at the back of a component and returns inside its bore.
// Positions in this table give the depth of each separate piece on the barrel.
export function makeLens(sides = 120) {
  const root = new Group()
  const solid = coatings(false)
  const glass = coatings(true, solid.uniforms)
  const parts: { mesh: Mesh; z: number; gap: number }[] = []
  function part(name: string, shape: Part, z: number, gap: number, material: ShaderMaterial = solid) {
    const mesh = new Mesh(shape.geometry(), material)
    mesh.name = name
    parts.push({ mesh, z, gap })
    root.add(mesh)
  }
  // Bayonet, stepped aluminum housing and rubber focusing sleeve.
  const body = new Part(sides)
    .band(0.65, 0.37, -0.55, -0.44, alloy)
    .band(0.68, 0.49, -0.47, -0.41, enamel)
    .band(0.74, 0.57, -0.43, -0.395, alloy)
    .band(0.755, 0.59, -0.4, -0.29, barrel)
    .turn(
      [
        [0.75, -0.35],
        [0.855, -0.239],
        [0.855, -0.15],
        [0.79, -0.1],
        [0.68, -0.25],
        [0.75, -0.35],
      ],
      enamel,
    )
    .band(0.864, 0.71, -0.234, -0.197, amber)
    .band(0.875, 0.704, -0.18, -0.083, barrel)
    .band(0.89, 0.68, -0.084, -0.044, alloy)
    .band(0.92, 0.67, -0.044, 0.005, enamel)
    .band(0.938, 0.66, 0.002, 0.34, grip, 0.015)
    .band(0.923, 0.665, 0.34, 0.397, enamel)
    .band(0.917, 0.714, 0.397, 0.412, alloy, 0.003)
    .band(0.902, 0.715, 0.409, 0.467, enamel)
    .band(0.857, 0.654, 0.426, 0.492, alloy)
    .band(0.785, 0.637, 0.49, 0.514, grip)
    .band(0.672, 0.581, 0.375, 0.491, enamel)
    .band(0.584, 0.422, -0.433, 0.38, ribbed)
    .band(0.435, 0.15, 0.204, 0.313, enamel)
    .turn(
      [
        [0.425, 0.305],
        [0.34, 0.341],
        [0, 0.352],
      ],
      optical,
    )
    .studs(8, 0, 0.821, 0.493, 0.022, enamel)
  for (let j = 0; j < 6; j++) {
    body.turn(
      [
        [0.866, 0.437],
        [0.867, 0.46],
        [0.846, 0.464],
      ],
      amber,
      8,
      0,
      0,
      (j * TAU) / 6,
      0.35,
    )
  }
  part('Housing', body, -0.48, -1.69)

  const iris = new Part(sides)
    .band(0.758, 0.705, -0.075, 0.285, barrel)
    .band(0.76, 0.714, 0.189, 0.201, alloy, 0.003)
    .band(0.83, 0.632, -0.051, 0.044, enamel)
    .band(0.837, 0.78, -0.034, 0.018, amber, 0.005)
    .band(0.814, 0.65, 0.03, 0.062, alloy)
    .band(0.752, 0.643, 0.057, 0.068, enamel)
    .band(0.653, 0.623, 0.036, 0.08, alloy)
    .band(0.643, 0.215, -0.014, 0.035, blade, 0.002)
    .studs(10, 0.1, 0.777, 0.062, 0.018, enamel)
  for (let i = 0; i < 9; i++) {
    iris.turn(
      [
        [0.691, 0.068],
        [0.691, 0.072],
        [0.672, 0.072],
      ],
      amber,
      6,
      0,
      0,
      (i * TAU) / 9,
      0.12,
    )
  }
  part('Iris', iris, 0.1, -0.87)

  const flint = new Part(sides)
    .turn(
      [
        [0.67, -0.043],
        [0.687, -0.029],
        [0.687, 0.029],
        [0.67, 0.042],
        [0.647, 0.041],
        [0.647, -0.043],
        [0.67, -0.043],
      ],
      alloy,
    )
    .band(0.692, 0.684, -0.017, 0.004, enamel, 0.002)
  part('Flint rim', flint, 0.265, -0.17)
  const element = new Part(sides).turn(
    [
      [0, -0.085],
      [0.48, -0.059],
      [0.657, -0.022],
      [0.657, 0.021],
      [0.52, 0.042],
      [0.36, 0.064],
      [0, 0.08],
    ],
    coated,
  )
  part('Flint glass', element, 0.265, -0.17, glass)

  const mount = new Part(sides)
    .band(0.892, 0.841, 0.027, 0.251, enamel)
    .band(0.9, 0.847, 0.129, 0.166, grip)
    .band(0.963, 0.76, -0.073, 0.059, amber, 0.012)
    .band(0.958, 0.834, 0.059, 0.073, alloy, 0.005)
    .band(0.89, 0.753, 0.055, 0.079, enamel)
    .band(0.786, 0.728, 0.072, 0.089, alloy)
    .band(0.964, 0.953, -0.025, 0.003, enamel, 0.002)
    .studs(6, 0.56, 0.928, 0.073, 0.019, enamel)
  part('Mount', mount, 0.455, 0.53)

  const crown = new Part(sides)
    .band(0.826, 0.739, -0.085, 0.074, enamel)
    .band(0.837, 0.811, -0.04, 0.021, ribbed)
    .band(0.824, 0.742, 0.073, 0.102, alloy)
    .band(0.8, 0.708, 0.092, 0.142, enamel)
    .band(0.756, 0.702, 0.132, 0.153, alloy)
    .turn(
      [
        [0.713, 0.149],
        [0.666, 0.126],
        [0.625, 0.118],
        [0.625, -0.063],
        [0.713, 0.149],
      ],
      ribbed,
    )
    .turn(
      [
        [0.628, 0.105],
        [0.545, 0.136],
        [0.44, 0.16],
        [0.31, 0.181],
        [0, 0.195],
      ],
      optical,
    )
    .turn(
      [
        [0, -0.078],
        [0.648, -0.052],
      ],
      optical,
    )
  part('Objective', crown, 0.633, 1.09)

  const front = new Part(sides)
    .band(1.009, 0.847, -0.129, 0.044, grip, 0.013)
    .band(1.003, 0.84, 0.042, 0.062, amber, 0.005)
    .band(1.0, 0.835, 0.058, 0.151, enamel)
    .band(0.99, 0.828, 0.15, 0.188, alloy)
    .band(0.983, 0.803, 0.169, 0.212, enamel)
    .band(0.962, 0.812, 0.208, 0.216, engraving, 0.002)
    .band(0.808, 0.785, 0.153, 0.216, alloy, 0.005)
    .band(0.79, 0.752, 0.079, 0.2, ribbed)
    .band(0.762, 0.726, 0.026, 0.116, enamel)
    .band(0.741, 0.704, 0.025, 0.065, amber)
  part('Face', front, 0.798, 1.815)

  function setSpread(amount: number) {
    for (const { mesh, z, gap } of parts) mesh.position.z = z + gap * amount
  }
  setSpread(1)
  return { root, uniforms: solid.uniforms, setSpread }
}
