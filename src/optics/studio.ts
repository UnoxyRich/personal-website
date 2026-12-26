import { Euler, PerspectiveCamera, Scene, WebGLRenderer } from 'three'
import { makeLens } from './lens.ts'

export const start = { yaw: -0.982, tilt: 0.467, amount: 1, shade: 1 }
export type Pose = typeof start

export function studio(canvas: HTMLCanvasElement, sides = 120, preserveDrawingBuffer = false) {
  const renderer = new WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: 'low-power',
    preserveDrawingBuffer,
  })
  const { root, setSpread, uniforms } = makeLens(sides)
  const scene = new Scene()
  scene.add(root)
  const camera = new PerspectiveCamera(24, 1, 0.1, 40)
  camera.position.z = 12
  const pose = new Euler()
  const fit = (width: number, height: number, ratio: number) => {
    renderer.setPixelRatio(ratio)
    renderer.setSize(width, height, false)
    uniforms.viewport.value = canvas.width
    camera.aspect = width / height
  }
  const position = ({ yaw, tilt, amount, shade }: Pose) => {
    uniforms.split.value = shade
    setSpread(amount)
    pose.set(0, yaw, tilt, 'ZYX')
    root.quaternion.setFromEuler(pose)
    root.rotateZ(-tilt)
    const shift = Math.sin(yaw) * Math.cos(yaw) * (0.14 + 0.96 * amount)
    root.position.set(-shift * Math.cos(tilt), -shift * Math.sin(tilt), 0)
    const extent = Math.abs(Math.sin(yaw)) * (1.05 + amount * 1.7)
    const spanX = Math.abs(Math.cos(tilt)) * extent + Math.hypot(Math.cos(yaw) * Math.cos(tilt), Math.sin(tilt))
    const spanY = Math.abs(Math.sin(tilt)) * extent + Math.hypot(Math.cos(yaw) * Math.sin(tilt), Math.cos(tilt))
    const visible = Math.max(spanX / camera.aspect, spanY, 1.25)
    camera.fov = (360 / Math.PI) * Math.atan((visible + 0.28) / camera.position.z)
    camera.updateProjectionMatrix()
  }
  const draw = () => renderer.render(scene, camera)
  return { root, camera, fit, position, draw, renderer }
}
