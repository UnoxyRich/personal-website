import {
  BackSide,
  BoxGeometry,
  Euler,
  Group,
  Matrix4,
  Mesh,
  Quaternion,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
} from 'three'
import type { Library } from './geometry.ts'
import { Surfaces, wire, textureField } from './materials.ts'
import { flowering, joinery, pagoda, shoot } from './shapes.ts'
import { fallenLeaves, forest, headland, mapleTree, mapleSprays, wind, nearLeaves } from './nature.ts'
import { clamp, mix, ramp, type Frame } from '../timeline.ts'
import skySource from './glsl/sky.frag?raw'

export function buildWorld(lib: Library, paint: Surfaces, small: boolean) {
  const scene = new Scene()
  const horizon = new Group()
  const stage = new Group()
  const u = paint.uniforms
  u.uBark.value = textureField(lib.maps.cortex)
  u.uSoil.value = textureField(lib.maps.loam)
  u.uVeins.value = textureField(lib.maps.veinField)
  const sky = new Mesh(
    new SphereGeometry(86, 28, 18),
    new ShaderMaterial({
      uniforms: u,
      side: BackSide,
      depthWrite: false,
      vertexShader:
        'varying vec3 dir; void main(){vec4 p=modelMatrix*vec4(position,1.); dir=p.xyz-cameraPosition; gl_Position=projectionMatrix*viewMatrix*p;}',
      fragmentShader: skySource,
    }),
  )
  sky.renderOrder = -5
  const moon = paint.mesh(wire(new SphereGeometry(0.83, 48, 32)), 'moon')
  const { hill, valley, distant } = forest(lib, paint, small)
  horizon.add(sky, moon, distant, hill)
  scene.add(horizon, stage)
  const house = new Group()
  const { lamp, rails } = joinery(lib, paint)
  const temple = pagoda(lib, paint)
  const bluff = headland(lib, paint, small)
  house.add(bluff)
  house.add(lamp, rails, temple, valley)
  const room = new Group()
  const right = paint.group(lib.parts.screen, true)
  const left = right.clone()
  right.rotation.y = -0.48
  left.rotation.y = 0.27
  room.add(right, left)
  const deck = new Group()
  const board = wire(new BoxGeometry(18, 0.104, 0.527))
  for (let i = 0; i < 18; i++) {
    const plank = paint.mesh(board, 'floor')
    plank.position.set(-1.1, -1.3815, -2.31 + i * 0.534)
    deck.add(plank)
  }
  const sill = paint.mesh(wire(new BoxGeometry(15, 0.12, 0.15)), 'lacquer')
  sill.position.set(-1, -1.266, -1.91)
  deck.add(sill)
  const runner = paint.group(lib.parts.runner)
  runner.scale.x = 2.15
  runner.position.set(-1, -1.324, 1.53)
  deck.add(runner, fallenLeaves(lib, paint, 34, 'cedar'))
  room.add(deck)
  const hall = paint.batch(lib.parts.hall)
  hall.scale.setScalar(1.43)
  const spray = mapleSprays(lib, paint, small)
  const crown = spray('midCrown')
  const filigree = spray('filigree')
  const fork = spray('highFork')
  const overhang = spray('overhang')
  stage.add(hall, crown, filigree, fork, overhang)
  const tree = mapleTree(lib, paint, small)
  const western = tree.clone()
  western.name = 'Maple on the west slope'
  horizon.add(western)
  const drift = wind(lib, paint)
  const closeLeaves = nearLeaves(lib, paint)
  stage.add(closeLeaves.scene)
  const blade = flowering(lib, paint)
  // Points of warm light recede down the slope behind the maple. The
  // camera's depth of field turns the distant wicks into soft highlights.
  const lights = new Group()
  const wick = wire(new SphereGeometry(1, 10, 8))
  for (const [x, y, z, radius] of [
    [-3.04, -1.31, -7.6, 0.122],
    [-2.46, -1.48, -7.97, 0.065],
    [-3.65, -0.95, -8.7, 0.076],
    [-2.19, -1.74, -5.6, 0.054],
    [2.39, -1.06, -6.7, 0.116],
    [3.15, -0.56, -5.6, 0.075],
    [2.93, -0.69, -5.91, 0.036],
  ]) {
    const light = paint.mesh(wick, 'wick')
    light.position.set(x, y, z)
    light.scale.setScalar(radius)
    lights.add(light)
  }
  stage.add(lights)
  const stem = shoot(paint)
  blade.group.add(stem)
  const garden = new Group()
  const stone = paint.group([...lib.parts.stone, ...lib.parts.cap], true)
  const oil = paint.group(lib.parts.oil, true)
  const flame = paint.group(lib.parts.flame, true)
  const paths = paint.group(
    lib.parts.path.map((part) => {
      if (part.material !== 'soil') return part
      const position = part.position.slice()
      // Continue the foreground soil past the original camera crop.
      for (let i = 2; i < position.length; i += 3) position[i] += Math.max(0, position[i] - 2.62) * 4.6
      return { ...part, position }
    }),
    true,
  )
  const shrubs = paint.group([...lib.parts.shrub, ...lib.parts.fern], true)
  const shoji = lib.parts.enclosure.filter((p) => p.name.startsWith('Beyond the garden'))
  const distantRoom = paint.batch(
    shoji.map((p) => (p.name.endsWith('Paper') ? { ...p, material: 'silk' } : p)),
  )
  distantRoom.position.set(2.88, -0.682, -0.75)
  garden.add(distantRoom)
  const splitBamboo = paint.batch([
    ...lib.parts.fence,
    ...lib.parts.enclosure.filter((p) => !shoji.includes(p)),
  ])
  // Extend the trees at the top edge of the source camera for a tall
  // viewport. Plant the trees and move the garden floor independently.
  const trunks = lib.parts.trunks.map((part) => {
    if (!part.name.startsWith('Acer /')) return part
    const position = part.position.slice()
    for (let i = 1; i < position.length; i += 3) position[i] += Math.max(0, position[i] - 3.72) * 4.8
    return { ...part, position }
  })
  const copse = paint.batch([...trunks, ...lib.parts.grove])
  const terrace = paint.batch(lib.parts.terrace)
  const floorCover = paint.batch([
    ...lib.parts.windfall,
    ...lib.parts.haircap,
    ...lib.parts.litter,
    ...lib.parts.details,
    ...lib.parts.understory,
  ])
  garden.add(stone, oil, flame, paths, shrubs, splitBamboo, terrace, floorCover, copse)
  stage.add(room, house, tree, blade.group, garden, drift.group)
  const pose = new Quaternion()
  // Convert the original parasol's pose into the garden's local space.
  const rest = new Quaternion()
  const landing = new Vector3()
  const restScale = new Vector3()
  const planted = new Matrix4().makeRotationY(0.11).setPosition(0.73, -0.08, -0.53)
  planted.multiply(new Matrix4().fromArray(lib.tables.rest).transpose()).decompose(landing, rest, restScale)
  const lampWorld = new Vector3(),
    ember = new Vector3()
  const point = new Vector3()
  const bright = new Vector3(-0.076, 0.407, 0.06)
  const base = new Vector3()
  const center = new Vector3()
  const sourceRoot = new Vector3(-0.036, -0.98, 0.38)
  const targetRoot = new Vector3(0, 0, 0.506)

  function update(f: Frame, time: number, portrait: boolean, aspect: number) {
    const { p, roof: r, approach: a, unfold: b, fan: h, settle: s, garden: g } = f
    const close = ramp(0.328, 0.46, p)
    const turn = ramp(0.29, 0.453, p)
    stage.scale.setScalar(portrait ? mix(0.945 - 0.12 * r - 0.066 * b, 0.693, s) : 1)
    const moonX = portrait ? mix(-6.24, -6.81, r) + a * 5.94 : mix(-10.25, -11.6, r) + a * 10.35
    moon.position.set(moonX - 18 * g, 5.79 + 2.64 * r + 7.35 * g, -54)
    moon.scale.setScalar(1.24 + 0.14 * r)
    u.uMoon.value.copy(moon.position)
    distant.position.set(-0.18 - 0.9 * r + 0.49 * a, -1.32 + 0.41 * r - 0.24 * a + 0.68 * g, -0.65)
    hill.scale.set(1.52, 0.635, 1.26)
    hill.position.set(
      -1.5 - 2.24 * r + 0.65 * a,
      -3.14 + 0.39 * r - 0.58 * a - 0.68 * g,
      -3.5 + 1.58 * r - 3.2 * g,
    )
    hill.rotation.y = -0.17 - 0.074 * r
    valley.position.y = 0.22 - (1 - ramp(0.05, 0.68, r)) * 5
    valley.visible = r > 0.05
    bluff.visible = r > 0.07
    bluff.position.y = -3.8 * (1 - ramp(0.07, 0.605, r))

    house.visible = a < 1
    lamp.visible = r < 1
    temple.visible = r > 0
    house.rotation.y = -0.6 + 0.255 * f.drift - 0.305 * r + 0.38 * turn + 0.115 * a
    const stay = mix(1, 1.12, r) + 0.042 * close
    house.scale.set(stay + 0.115 * r, stay, stay + 0.115 * r)
    house.position.set(
      -1.85 * a - 2.4 * g,
      -0.054 - 0.29 * r - 1.28 * a - 1.3 * g,
      -0.22 + 0.4 * f.drift - 0.51 * r - 13.5 * a - 6.8 * g,
    )
    house.position.y -= 6 * ramp(0.55, 1, a)
    const lift = ramp(0.206, 0.292, p)
    room.visible = lift < 1
    const edge = portrait ? 2.97 : Math.min(3.75, Math.max(2.42, aspect * 1.91))
    right.position.set(edge + 6.1 * lift, 1.547, -1.37 - 0.5 * f.drift)
    left.position.set(-edge * 1.79 - 6.1 * lift, 1.547, -1.37 - 0.5 * f.drift)
    deck.position.set(0, -4.65 * lift, -0.1 - 1.18 * lift)
    room.position.y = house.position.y - (stay - 1) * 1.3296
    const sweep = ramp(0.404, 0.66, p)
    const courtyard = ramp(0.185, 0.364, p)
    hall.position.set(-2.31 - 2.68 * courtyard, 1.16 - 2.3 * courtyard - 2.26 * a, -7.35 - 2.68 * r - 3.2 * a)
    hall.rotation.y = 0.18 - 0.22 * r
    hall.visible = g < 1
    crown.scale.setScalar(13.8 - 4.3 * a)
    crown.position.set(
      -0.39 - 2.32 * r + 1.11 * a,
      1.26 + 1.34 * r - 2.17 * a + 6.84 * g,
      -3.32 - 0.85 * r + 2.69 * a,
    )
    crown.rotation.set(0.04, -0.08 - 0.08 * r, 0.08 + 0.2 * a)
    fork.scale.setScalar(11.5 - 3 * a)
    fork.position.set(
      -2.52 - 0.95 * r + 0.77 * a,
      1.89 + 0.915 * r - 1.52 * a + 6.1 * g,
      -3.84 - 1.74 * r + 3.63 * a,
    )
    fork.rotation.set(0.06, 0.11, -0.14 + 0.27 * r)
    filigree.scale.setScalar(9.67 - 2.17 * a)
    filigree.position.set(
      -0.72 - 2.01 * r + 2.63 * a,
      1.68 + 0.84 * r - 1.63 * a + 6 * g,
      -2.94 + 1.17 * r + 0.14 * a,
    )
    filigree.rotation.set(0, -0.28, 0.19 - 0.32 * r)
    overhang.scale.setScalar(6.27)
    overhang.position.set(-1.27 + 0.45 * a, 3.42 + 0.27 * r - 1.85 * a + 6 * g, -1.69 - 0.88 * r + 1.48 * a)
    overhang.rotation.set(-0.028, 0.18, 0.07)
    overhang.visible = crown.visible = filigree.visible = fork.visible = g < 1
    tree.position.set(
      (portrait ? 2.04 : 2.21) + 0.57 * r - 1.57 * sweep + 1.26 * g,
      1.13 + 1.24 * r + 0.95 * sweep + 3.37 * g,
      -1.83 + 2.69 * r - 4.84 * sweep - 0.64 * g,
    )
    tree.rotation.set(0.05 - 0.14 * r, 0.12 - 0.3 * turn, 0.11 - 0.35 * r + 0.62 * sweep)
    tree.scale.set(-2.23 - 0.35 * r, 2.23 + 0.21 * r, 1.64)
    western.position.set(
      -7.38 - 1.65 * r + 3.55 * a - 2.75 * g,
      1.18 + 1.75 * r + 0.28 * a,
      -2.18 - 3.3 * r + 0.84 * a,
    )
    western.scale.set(3.4, 3.46, 2.08)
    western.rotation.set(-0.09, -0.21, -0.056)
    drift.move(time, p)
    closeLeaves.move(p, time, portrait)
    lights.visible = p > 0.461 && p < 0.8
    lights.position.set(
      -0.18 * f.linger,
      -8 * (1 - ramp(0.462, 0.615, p)) - 7 * ramp(0.689, 0.8, p),
      0.82 * f.linger,
    )
    drift.group.position.y = -0.12 * r + 0.41 * a
    // Bring a fork forward from the canopy, then open it in place.
    const appear = ramp(0.377, 0.534, p)
    blade.group.visible = appear > 0
    blade.blade.visible = b > 0.002
    blade.crown.visible = h > 0.02
    blade.crown.scale.setScalar(ramp(0.31, 0.85, h))
    blade.crown.position.copy(sourceRoot).lerp(targetRoot, h)
    stem.visible = h < 0.97
    stem.scale.setScalar(Math.max(0.0001, 1 - ramp(0.09, 0.94, h)))
    stem.position.copy(sourceRoot).lerp(targetRoot, h).addScaledVector(sourceRoot, -stem.scale.x)
    blade.dew.visible = b > 0.87 && h < 0.072
    blade.dew.children.forEach((drop, i) => {
      const size = ramp(0.88 + i * 0.006, 0.99, b) * (1 - ramp(0, 0.07, h))
      drop.scale.setScalar(Math.max(size, 0.0001))
    })
    const open = mix(0.52, 1.016, appear) + 0.065 * f.linger
    const scale = mix(mix(open, 1.025, h), restScale.x, s)
    blade.group.scale.setScalar(scale * ramp(0, 0.28, appear))
    pose.setFromEuler(
      new Euler(
        0.12 - 0.21 * f.linger + 0.09 * h,
        -0.41 * (1 - b) + 0.17 * f.linger - 0.13 * h,
        0.44 * (1 - b) - 0.14 * b - 0.13 * f.linger + 0.43 * h,
      ),
    )
    blade.group.quaternion.copy(pose).slerp(rest, s)
    // Compensate the shifting root while the star of veins becomes a circle.
    const anchor = ramp(0.0, 1, h)
    base.copy(sourceRoot).lerp(targetRoot, h).multiplyScalar(-scale).applyQuaternion(blade.group.quaternion)
    point.set(2.89 * (1 - appear), -2.21 * (1 - appear) + 0.17 * b, -0.99 * (1 - appear) + 0.28 * b)
    center.set(0.02, -0.64, 0.46)
    point.lerp(center.add(base), 4 * anchor * (1 - anchor) * 0.49)
    point.lerp(landing, s)
    blade.group.position.copy(point)
    garden.visible = g > 0
    copse.scale.y = 0.47 + 0.53 * ramp(0.0, 0.73, g)
    garden.position.set(
      0.73 + 0.57 * (1 - g),
      -0.08 - 4.2 * (1 - g) - 4.2 * (1 - ramp(0, 0.65, g)),
      -0.53 - 6.15 * (1 - g),
    )
    garden.rotation.y = 0.11 + 0.26 * (1 - g)
    flame.scale.set(1, 1 + 0.009 * Math.sin(time * 4), 1)
    stage.updateMatrixWorld(true)
    u.uGardenInverse.value.copy(garden.matrixWorld).invert()
    lampWorld.set(0, 0, 0).applyMatrix4(house.matrixWorld)
    ember.copy(bright).applyMatrix4(garden.matrixWorld)
    u.uWarm.value.copy(lampWorld).lerp(ember, clamp(g))
  }
  return { scene, horizon, stage, update }
}
