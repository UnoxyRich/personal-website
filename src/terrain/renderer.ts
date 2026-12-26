import type { Model, V } from './mesh.ts'
export type Pose = { focus: V; distance: number; yaw: number; tilt: number; fov: number; center?: number }
const vertex = `#version 300 es
layout(location=0) in vec3 position;
layout(location=1) in vec3 tint;
uniform vec3 focus;
uniform vec4 orbit;
uniform vec4 projection;
out vec3 bary;
out vec3 ink;
void main(){
  vec3 p=position-focus;
  vec3 local=vec3(orbit.x*p.x-orbit.y*p.z,p.y,orbit.y*p.x+orbit.x*p.z);
  vec2 q=vec2(local.x,orbit.z*local.y-orbit.w*local.z);
  float depth=projection.z-(orbit.w*local.y+orbit.z*local.z);
  gl_Position=vec4(q*projection.xy+vec2(projection.w*depth,0.),1.001*depth-0.20,depth);
  ink=tint;
  bary=vec3(0.0);
  bary[gl_VertexID%3]=1.0;
}`
const fragment = `#version 300 es
precision highp float;
in vec3 bary;
in vec3 ink;
uniform vec2 pixel;
out vec4 fragColor;
void main(){
  vec3 grad=sqrt(dFdx(bary)*dFdx(bary)+dFdy(bary)*dFdy(bary));
  vec3 span=bary/max(grad,vec3(0.00001));
  float distanceToEdge=min(span.x,min(span.y,span.z));
  float density=dot(grad,vec3(1.))*pixel.x;
  float weight=min(1.0,1.4/(.55+density));
  float stroke=1.0-smoothstep(max(0.0,pixel.y-0.68),pixel.y+0.70,distanceToEdge);
  fragColor=vec4(ink*stroke*weight,1.);
}`

// Empty faces only occlude the wires behind them. All visible detail is geometry.
export function renderer(canvas: HTMLCanvasElement, keep = false) {
  const gl = canvas.getContext('webgl2', {
    antialias: false,
    alpha: false,
    preserveDrawingBuffer: keep,
    powerPreference: 'low-power',
  })
  if (!gl) throw new Error('WebGL 2 unavailable')
  const program = gl.createProgram()!
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type)!
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
      throw new Error(gl.getShaderInfoLog(shader) || 'Shader failed')
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('Shader link failed')
  gl.useProgram(program)
  const uniform = (name: string) => gl.getUniformLocation(program, name)
  const focus = uniform('focus'),
    orbit = uniform('orbit'),
    projection = uniform('projection'),
    pixel = uniform('pixel')
  const buffer = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.enableVertexAttribArray(0)
  gl.enableVertexAttribArray(1)
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0)
  gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12)
  gl.enable(gl.DEPTH_TEST)
  gl.clearColor(0, 0, 0, 1)
  let count = 0,
    ratio = 1
  return {
    load(model: Model) {
      count = model.triangles * 3
      gl.bufferData(gl.ARRAY_BUFFER, model.vertices, gl.STATIC_DRAW)
    },
    fit(w: number, h: number, dpr = 1) {
      ratio = dpr
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
      gl.viewport(0, 0, canvas.width, canvas.height)
    },
    draw(pose: Pose, width = 0.39) {
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
      const { yaw, tilt, distance, fov, center = 0.5 } = pose
      const zoom = 1 / Math.tan((fov * Math.PI) / 360)
      gl.uniform3fv(focus, pose.focus)
      gl.uniform4f(orbit, Math.cos(yaw), Math.sin(yaw), Math.cos(tilt), Math.sin(tilt))
      gl.uniform4f(projection, (zoom * canvas.height) / canvas.width, zoom, distance, center * 2 - 1)
      gl.uniform2f(pixel, ratio, width * ratio)
      gl.drawArrays(gl.TRIANGLES, 0, count)
    },
  }
}
