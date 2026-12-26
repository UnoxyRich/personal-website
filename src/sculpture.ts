// A shared surface shows the underlying mesh and the shaded result.
// No animation loop. Redraw only when the view or the slider changes.
import { Mesh, PerspectiveCamera, Scene, ShaderMaterial, TorusKnotGeometry, WebGLRenderer } from 'three'

const figure = document.querySelector<HTMLElement>('#sculpture')!
const canvas = figure.querySelector('canvas')!
const controls = figure.querySelector('figcaption')!
const slider = figure.querySelector('input')!
const fallback = figure.querySelector('img')!

function graphic() {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' })
  const scene = new Scene()
  const camera = new PerspectiveCamera(36, 1, 0.1, 50)
  camera.position.z = 6.15
  const shape = new TorusKnotGeometry(1, 0.37, 240, 48, 2, 3)
  shape.center()
  const shade = new ShaderMaterial({
    uniforms: { split: { value: 0.5 } },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vPosition;
      varying vec2 vUV;
      varying float vX;
      void main(){
        vec4 mv = modelViewMatrix * vec4(position, 1.);
        vNormal = normalMatrix * normal;
        vPosition = mv.xyz;
        vUV = uv;
        gl_Position = projectionMatrix * mv;
        vX = gl_Position.x / gl_Position.w * .5 + .5;
      }
    `,
    fragmentShader: `
      varying vec3 vNormal;
      varying vec3 vPosition;
      varying vec2 vUV;
      varying float vX;
      uniform float split;
      void main(){
        vec3 n = normalize(vNormal);
        vec3 v = normalize(-vPosition);
        vec3 r = reflect(-v, n);
        float edge = pow(1. - max(0.,dot(n,v)), 2.6);
        float key = max(0.,dot(n, normalize(vec3(-.65, .84, .48))));
        float back = max(0.,dot(n, normalize(vec3(.5,.75,-.83))));
        float floorLight = max(0.,dot(n, normalize(vec3(.6,-1.,.42))));
        float shadow = smoothstep(-7.7, -4.8, vPosition.z);
        float softbox = smoothstep(.5, .96, dot(r,normalize(vec3(-.5,.82,.42))));
        float line = pow(1. - min(1.,abs(r.x - .65 + r.y*.45)), 15.);
        vec3 copper = mix(vec3(.12,.049,.022), vec3(1.,.63,.32), key);
        copper += vec3(.56,.35,.22) * floorLight + vec3(.38,.52,.7) * back;
        copper += vec3(.26,.5,.69)*edge + vec3(.32,.43,.54)*softbox;
        copper += vec3(.6,.39,.22)*line + vec3(.22,.15,.11)*pow(floorLight,15.);
        vec2 uv = vUV * vec2(120.,24.);
        vec2 q = abs(fract(uv - .5) - .5);
        vec2 d = q / max(fwidth(uv), vec2(.0001));
        float grid = 1. - smoothstep(.05, 1.04, min(d.x,d.y));
        float density = 1. - smoothstep(.36, 1.8, max(fwidth(uv.x), fwidth(uv.y)));
        vec3 wire = vec3(.036,.075,.107)+vec3(.043,.07,.108)*key;
        wire += mix(vec3(.38,.58,.73),vec3(1.,.9,.72), key)*grid*(.55+.45*density);
        wire += vec3(.24,.32,.43)*edge;
        float boundary = mix(1.045, -.045, split);
        float blend = smoothstep(boundary-.013, boundary+.013, vX);
        vec3 color = mix(wire, copper, blend);
        color *= .47 + .62*shadow;
        color += vec3(1.,.72,.42) * (1. - smoothstep(.0, .008, abs(vX-boundary)));
        gl_FragColor = vec4(color,1.);
      }
    `,
  })
  const knot = new Mesh(shape, shade)
  scene.add(knot)
  const calm = matchMedia('(prefers-reduced-motion: reduce)')
  let x = 0, y = 0, frame = 0
  const draw = () => {
    frame = 0
    shade.uniforms.split.value = slider.valueAsNumber / 100
    slider.setAttribute('aria-valuetext', slider.value + '% shaded')
    knot.rotation.set(-0.42 + y, -0.28 + x, -0.42)
    renderer.render(scene, camera)
  }
  const schedule = () => { if (!frame) frame = requestAnimationFrame(draw) }
  const resize = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight
    if (!w || !h) return
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    draw()
  }
  resize()
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  slider.addEventListener('input', schedule)
  const reset = () => {
    x = y = 0
    schedule()
  }
  canvas.addEventListener('pointermove', event => {
    if (calm.matches || event.pointerType !== 'mouse') return
    x = (event.offsetX / canvas.clientWidth - 0.5) * 0.42
    y = (event.offsetY / canvas.clientHeight - 0.5) * 0.33
    schedule()
  })
  canvas.addEventListener('pointerleave', reset)
  calm.addEventListener('change', reset)
  controls.hidden = false
  fallback.hidden = true
  canvas.addEventListener('webglcontextlost', () => {
    observer.disconnect()
    controls.hidden = true
    fallback.hidden = false
  })
}
if ('WebGL2RenderingContext' in window) {
  try {
    graphic()
  } catch {
    fallback.hidden = false
    controls.hidden = true
  }
}
