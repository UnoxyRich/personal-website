// A completed buffer is tagged by its camera sample, never by a delayed frame number.
#import <Metal/Metal.h>
#include <atomic>
#include "IUnityGraphics.h"
#include "IUnityGraphicsMetal.h"

static IUnityGraphicsMetalV2* metal;
static id<MTLCommandBuffer> start;
static std::atomic<int64_t> ns[65536];

extern "C" void UNITY_INTERFACE_EXPORT UNITY_INTERFACE_API UnityPluginLoad(IUnityInterfaces* api) {
    metal = api->Get<IUnityGraphicsMetalV2>();
}
static void UNITY_INTERFACE_API sample(int token) {
    int slot = token >> 1;
    if (slot < 0 || slot >= 65536 || !metal) return;
    if (!(token & 1)) {
        metal->EndCurrentCommandEncoder();
        metal->CommitCurrentCommandBuffer();
        start = metal->CurrentCommandBuffer();
        return;
    }
    metal->EndCurrentCommandEncoder();
    id<MTLCommandBuffer> end = metal->CurrentCommandBuffer();
    if (!end || end != start) {
        ns[slot] = -1;
    } else {
        [end addCompletedHandler:^(id<MTLCommandBuffer> cb) {
            ns[slot] = cb.status == MTLCommandBufferStatusCompleted
                 ? (int64_t)llround(1.e9 * (cb.GPUEndTime - cb.GPUStartTime)) : -2;
        }];
    }
    start = nil;
    id<MTLCommandBuffer> submitted = metal->CommitCurrentCommandBuffer();
    [submitted waitUntilCompleted];
}
extern "C" UnityRenderingEvent UNITY_INTERFACE_EXPORT GetSampleEvent() { return sample; }
extern "C" int64_t UNITY_INTERFACE_EXPORT SampleNs(int slot) {
    return slot >= 0 && slot < 65536 ? ns[slot].load() : -3;
}
