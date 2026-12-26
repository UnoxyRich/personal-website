import type { Pose } from './renderer.ts'
import type { V } from './mesh.ts'

export const valleyViews: (Pose & { name: string })[] = [
  {
    name: 'Alpine valley',
    focus: [-0.36, 2.32, -2.41],
    distance: 23.9,
    yaw: 0.143,
    tilt: 0.35,
    fov: 42,
    center: 0.686,
  },
  { name: 'Summit', focus: [-0.18, 6.05, -4], distance: 12.8, yaw: 0.47, tilt: 0.125, fov: 33, center: 0.71 },
  {
    name: 'River bend',
    focus: [-0.43, 1.28, 3.96],
    distance: 12.9,
    yaw: -0.46,
    tilt: 0.29,
    fov: 38,
    center: 0.7,
  },
]

export const treePose: Pose = { focus: [-0.27, 1.52, 0], distance: 12.5, tilt: 0.122, yaw: -0.35, fov: 37.6 }

// On narrow screens the text sits above, instead of next to, the landscape.
export function valleyView(index: number, stacked: boolean): Pose {
  const pose = valleyViews[index]
  return { ...pose, center: stacked ? 0.5 : pose.center }
}

export function mapleView(aspect: number, yaw = treePose.yaw, tilt = treePose.tilt, zoom = 0): Pose {
  const focus: V = [treePose.focus[0], treePose.focus[1] + 0.65 * (1 - Math.cos(yaw + 0.35)) * 0.06, 0]
  const height =
    0.341 + 0.134 * Math.max(0, Math.abs(tilt) - 0.12) + 0.025 * Math.abs(Math.sin((yaw + 0.35) * 0.5))
  const width = 0.406 + Math.abs(Math.sin(yaw)) * 0.011
  const fov = (Math.atan(Math.max(height, width / aspect)) * 360) / Math.PI
  return { ...treePose, focus, yaw, tilt, fov: fov / (1 + zoom * 0.78) }
}
