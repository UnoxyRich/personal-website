// One isolated pass on real Apple hardware. No swap chain, window, game
// editor or display clock. The JS harness supplies the indexed Kōyō meshes.
import Foundation
import Metal

let gpu: MTLDevice = {
  guard let device = MTLCreateSystemDefaultDevice() else { fatalError("A Metal GPU is required") }
  return device
}()
let queue = gpu.makeCommandQueue()!
let root = URL(fileURLWithPath: CommandLine.arguments[1], isDirectory: true)
let width = 1920
let height = 1080
let source = """
  #include <metal_stdlib>
  using namespace metal;
  struct Vertex { float4 p, n; };
  struct Varying {
      float4 clip [[position]];
      float3 normal;
      float3 pos;
      float material [[flat]];
  };
  vertex Varying lantern(uint i [[vertex_id]], uint slot [[instance_id]],
                         device const Vertex *mesh [[buffer(0)]],
                         constant float4 &a [[buffer(1)]]) {
      Vertex v = mesh[i];
      float3 p = v.p.xyz - float3(0., .281667, 0.);
      float x = p.x * a.x - p.z * a.y;
      float z = p.z * a.x + p.x * a.y;
      float y = p.y * a.z - z * a.w;
      float2 centre = (float2(slot % 8, slot / 8) - 3.5) * .25;
      float2 xy = centre + float2(x * .5625, y) * .235;
      float depth = .5 - .9 * (z * a.z + p.y * a.w);
      return {float4(xy, depth, 1.), v.n.xyz, v.p.xyz, v.p.w};
  }
  fragment float4 light(Varying in [[stage_in]]) {
      float3 n = in.normal * rsqrt(max(dot(in.normal, in.normal), 1.e-7));
      float sky = max(dot(n, normalize(float3(-.56, .77, .32))), 0.);
      float3 lamp = float3(0., .006, 0.) - in.pos;
      float fire = .18 + max(dot(n, normalize(lamp)), 0.);
      float3 bronze = float3(.28, .17, .092);
      float3 brass = float3(.74, .43, .21);
      float3 finish = mix(bronze, brass, saturate(in.material));
      float3 lit = finish * (.33 + sky * float3(.62, .79, 1.));
      lit += float3(1., .42, .11) * fire / (.7 + 130. * dot(lamp,lamp));
      if(in.material > 1.5) lit = float3(1., .73, .42) * (1. - 19. * in.pos.y * in.pos.y);
      return float4(lit, 1.);
  }
  """

let library = try gpu.makeLibrary(source: source, options: nil)
let descriptor = MTLRenderPipelineDescriptor()
descriptor.vertexFunction = library.makeFunction(name: "lantern")
descriptor.fragmentFunction = library.makeFunction(name: "light")
descriptor.colorAttachments[0].pixelFormat = .rgba8Unorm
descriptor.depthAttachmentPixelFormat = .depth32Float
let pipeline = try gpu.makeRenderPipelineState(descriptor: descriptor)
let depthTest = MTLDepthStencilDescriptor()
depthTest.depthCompareFunction = .less
depthTest.isDepthWriteEnabled = true
let depthState = gpu.makeDepthStencilState(descriptor: depthTest)!

func surface(_ format: MTLPixelFormat) -> MTLTexture {
  let image = MTLTextureDescriptor.texture2DDescriptor(
    pixelFormat: format, width: width, height: height, mipmapped: false)
  image.usage = .renderTarget
  image.storageMode = .private
  return gpu.makeTexture(descriptor: image)!
}
let rgba = surface(.rgba8Unorm)
let targets = MTLRenderPassDescriptor()
targets.colorAttachments[0].texture = rgba
targets.colorAttachments[0].clearColor = MTLClearColorMake(0, 0, 0, 0)
targets.colorAttachments[0].loadAction = .clear
targets.colorAttachments[0].storeAction = .store
targets.depthAttachment.texture = surface(.depth32Float)
targets.depthAttachment.loadAction = .clear
targets.depthAttachment.clearDepth = 1.0
targets.depthAttachment.storeAction = .dontCare

func load(_ name: String) throws -> MTLBuffer {
  let data = try Data(contentsOf: root.appendingPathComponent(name))
  return data.withUnsafeBytes {
    gpu.makeBuffer(bytes: $0.baseAddress!, length: $0.count, options: .storageModeShared)!
  }
}
struct Mesh {
  let vertices: MTLBuffer
  let indices: MTLBuffer
  init(_ key: String) throws {
    vertices = try load(key + ".vertices")
    indices = try load(key + ".indices")
  }
}
let models = try [Mesh("source"), Mesh("optimized")]

func pass(_ model: Int, _ view: Int) -> Int {
  let mesh = models[model]
  let pan = Float(view % 24) * .pi / 12
  let tilt = Float(view / 24 - 1) * .pi / 9
  var angles = SIMD4(cos(pan), sin(pan), cos(tilt), sin(tilt))
  let command = queue.makeCommandBuffer()!
  let encoder = command.makeRenderCommandEncoder(descriptor: targets)!
  encoder.setRenderPipelineState(pipeline)
  encoder.setDepthStencilState(depthState)
  encoder.setVertexBuffer(mesh.vertices, offset: 0, index: 0)
  encoder.setVertexBytes(&angles, length: MemoryLayout.size(ofValue: angles), index: 1)
  encoder.drawIndexedPrimitives(
    type: .triangle, indexCount: mesh.indices.length / 2,
    indexType: .uint16, indexBuffer: mesh.indices, indexBufferOffset: 0, instanceCount: 64)
  encoder.endEncoding()
  command.commit()
  command.waitUntilCompleted()
  precondition(
    command.status == .completed && command.gpuStartTime > 0
      && command.gpuEndTime > command.gpuStartTime)
  return Int(((command.gpuEndTime - command.gpuStartTime) * 1_000_000_000).rounded())
}

// Read back the alpha channel with a separate, untimed blit. Require all 64
// cells to contain a lamp and clear space on every side.
func coverage() -> [Int] {
  let pitch = width * 4
  let pixels = gpu.makeBuffer(length: pitch * height, options: .storageModeShared)!
  let command = queue.makeCommandBuffer()!
  let copy = command.makeBlitCommandEncoder()!
  copy.copy(
    from: rgba, sourceSlice: 0, sourceLevel: 0,
    sourceOrigin: MTLOrigin(x: 0, y: 0, z: 0),
    sourceSize: MTLSize(width: width, height: height, depth: 1),
    to: pixels, destinationOffset: 0, destinationBytesPerRow: pitch,
    destinationBytesPerImage: pitch * height)
  copy.endEncoding()
  command.commit()
  command.waitUntilCompleted()
  precondition(command.status == .completed)
  var counts = Array(repeating: 0, count: 64)
  let data = pixels.contents().assumingMemoryBound(to: UInt8.self)
  for y in 0..<height {
    for x in 0..<width where data[y * pitch + 4 * x + 3] > 0 {
      precondition(x % 240 != 0 && x % 240 != 239 && y % 135 != 0 && y % 135 != 134)
      counts[y / 135 * 8 + x / 240] += 1
    }
  }
  precondition(counts.allSatisfy { $0 > 500 })
  return counts
}

var counts = [[Int]]()
for model in 0...1 {
  _ = pass(model, 24)
  counts.append(coverage())
}
for k in 0..<72 {
  autoreleasepool { _ = pass(k % 2, k) }
}
var samples = [[Int]]()
// Swap the first draw of each pair on every view and repeat. One full
// course covers 24 azimuths at three elevations for each mesh.
for lap in 0..<6 {
  for view in 0..<72 {
    autoreleasepool {
      let first = (view + lap) % 2
      let a = pass(first, view)
      let b = pass(1 - first, view)
      samples.append(first == 0 ? [a, b] : [b, a])
    }
  }
}
let output: [String: Any] = ["gpu": gpu.name, "samples": samples, "coverage": counts]
try JSONSerialization.data(withJSONObject: output).write(
  to: root.appendingPathComponent("timings.json"))
