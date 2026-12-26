using System;
using System.Collections;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using Unity.Profiling;
using UnityEngine;
using UnityEngine.Rendering;

// A single camera renders to a texture in a windowless Unity player.
// All arms use this path. Only the measured draws receive unique timing slots.
public sealed class MapleReplay : MonoBehaviour
{
    [DllImport("MapleClock")]
    static extern IntPtr GetSampleEvent();
    [DllImport("MapleClock")]
    static extern long SampleNs(int slot);
    readonly bool returning = Environment.GetEnvironmentVariable("REPLAY_RETURN") == "1";
    int Width => returning ? 1280 : 960;
    const int Height = 540, Sweeps = 18, Count = 96;
    static readonly string[] Cases = { "stillCut", "windCut", "stillFade", "windFade", "narrow", "indexed" };
    static readonly int[] Order = { 0, 1, 5, 2, 4, 3 };
    static readonly float[] Sites = { -6.8f, 0, 6.8f };
    readonly Mesh[,] meshes = new Mesh[2, 2];
    readonly List<LODGroup> groups = new List<LODGroup>();
    Camera eye;
    Material material;
    RenderTexture target;
    Texture2D readback;
    ProfilerRecorder triangles;
    IntPtr clock;
    int slot;
    const int Settle = 2; // Draw each pose twice before measuring it.
    string dest;
    struct Row
    {
        internal int block, order, variant, step, token, objects, fine;
        internal long triangles;
        internal float distance;
    }
    readonly List<Row> rows = new List<Row>(14400);

    void LoadPair(int level, string resource)
    {
        using var reader = new BinaryReader(new MemoryStream(Resources.Load<TextAsset>(resource).bytes));
        int unique = reader.ReadInt32(), corners = reader.ReadInt32();
        var pos = new Vector3[unique];
        var color = new Color[unique];
        for (int i = 0; i < unique; i++)
        {
            pos[i] = new Vector3(reader.ReadSingle(), reader.ReadSingle(), reader.ReadSingle());
            color[i] = new Color(reader.ReadSingle(), reader.ReadSingle(), reader.ReadSingle());
        }
        var index = new int[corners];
        for (int i = 0; i < corners; i++)
            index[i] = reader.ReadInt32();
        if (reader.BaseStream.Position != reader.BaseStream.Length)
            throw new InvalidDataException(resource);
        for (int reused = 0; reused < 2; reused++)
        {
            var mesh = new Mesh { name = resource + reused, indexFormat = IndexFormat.UInt32 };
            mesh.vertices = reused == 1 ? pos : index.Select(i => pos[i]).ToArray();
            mesh.colors = reused == 1 ? color : index.Select(i => color[i]).ToArray();
            mesh.triangles = reused == 1 ? index : Enumerable.Range(0, corners).ToArray();
            mesh.bounds = new Bounds(new Vector3(0, 2, 0), new Vector3(9, 9, 9));
            mesh.UploadMeshData(true);
            meshes[level, reused] = mesh;
        }
    }

    void Setup()
    {
        CultureInfo.CurrentCulture = CultureInfo.InvariantCulture;
        dest = Environment.GetEnvironmentVariable("REPLAY_OUT");
        if (string.IsNullOrEmpty(dest))
            throw new ArgumentException("Set REPLAY_OUT first");
        Directory.CreateDirectory(dest);
        if (SystemInfo.graphicsDeviceType != GraphicsDeviceType.Metal)
            throw new Exception("Requires Metal");
        Debug.Log("Maple " + Application.unityVersion + " " + SystemInfo.graphicsDeviceName);
        clock = GetSampleEvent();
        Time.captureFramerate = 60;
        QualitySettings.enableLODCrossFade = true;
        QualitySettings.lodBias = 1;
        QualitySettings.maximumLODLevel = 0;
        QualitySettings.vSyncCount = 0;
        Application.targetFrameRate = -1;
        target =
            new RenderTexture(Width, Height, 24, RenderTextureFormat.ARGB32, RenderTextureReadWrite.Linear);
        target.Create();
        readback = new Texture2D(Width, Height, TextureFormat.RGB24, false, true);
        eye = new GameObject("Eye").AddComponent<Camera>();
        eye.enabled = false;
        eye.targetTexture = target;
        eye.fieldOfView = 36;
        eye.aspect = (float)Width / Height;
        eye.clearFlags = CameraClearFlags.SolidColor;
        eye.backgroundColor = new Color(.012f, .016f, .025f);
        eye.allowHDR = false;
        eye.allowMSAA = false;
        eye.useOcclusionCulling = false;
        eye.renderingPath = RenderingPath.Forward;
        material = new Material(Resources.Load<Shader>("Autumn"));
        material.enableInstancing = false;
        LoadPair(0, "Fine");
        LoadPair(1, "Far");
        foreach (float x in Sites)
        {
            var tree = new GameObject("Maple");
            tree.transform.position = new Vector3(x, 0, 0);
            tree.transform.rotation = Quaternion.Euler(0, x * 6, 0);
            var lod = tree.AddComponent<LODGroup>();
            lod.animateCrossFading = false;
            groups.Add(lod);
            for (int i = 0; i < 2; i++)
            {
                var obj = new GameObject(i == 0 ? "Fine" : "Far");
                obj.transform.SetParent(tree.transform, false);
                obj.AddComponent<MeshFilter>();
                var r = obj.AddComponent<MeshRenderer>();
                r.sharedMaterial = material;
                r.shadowCastingMode = ShadowCastingMode.Off;
                r.receiveShadows = false;
                r.lightProbeUsage = LightProbeUsage.Off;
                r.reflectionProbeUsage = ReflectionProbeUsage.Off;
                obj.AddComponent<MapleWitness>().near = i == 0;
            }
        }
        triangles = ProfilerRecorder.StartNew(ProfilerCategory.Render, "Triangles Count");
        if (!triangles.Valid)
            throw new Exception("Triangle recorder unavailable");
    }

    void SelectCase(int id)
    {
        if (id == 0 || id == 2)
            material.DisableKeyword("MAPLE_WIND");
        else
            material.EnableKeyword("MAPLE_WIND");
        foreach (var group in groups)
        {
            var levels = new LOD[2];
            for (int i = 0; i < 2; i++)
            {
                var obj = group.transform.GetChild(i);
                obj.GetComponent<MeshFilter>().sharedMesh = meshes[i, id == 5 ? 1 : 0];
                levels[i] = new LOD(i == 0 ? .32f : .01f, new Renderer[] { obj.GetComponent<MeshRenderer>() });
                levels[i].fadeTransitionWidth = i == 0 ? (id == 4 ? .08f : .32f) : 0f;
            }
            group.fadeMode = id < 2 ? LODFadeMode.None : LODFadeMode.CrossFade;
            group.SetLODs(levels);
            group.localReferencePoint = new Vector3(0, 2.1f, 0);
            group.size = 6.2f;
        }
    }

    void Render(float distance, float phase, bool measure, int returningFrame = -1)
    {
        if (returningFrame < 0)
        {
            eye.transform.position = new Vector3(0, 2.1f, -distance);
            eye.transform.rotation = Quaternion.identity;
        }
        else
            ReturnView(returningFrame, distance);
        material.SetFloat("_Gust", phase);
        MapleWitness.visible = 0;
        MapleWitness.fine = 0;
        GL.IssuePluginEvent(clock, 2 * (measure ? slot : 65535));
        eye.Render();
        GL.IssuePluginEvent(clock, 2 * (measure ? slot : 65535) + 1);
    }

    void Capture(string name)
    {
        var old = RenderTexture.active;
        RenderTexture.active = target;
        readback.ReadPixels(new Rect(0, 0, Width, Height), 0, 0, false);
        RenderTexture.active = old;
        File.WriteAllBytes(Path.Combine(dest, name + ".png"), readback.EncodeToPNG());
    }

    // The second path was specified after the first experiment. It has
    // independent repeats of the original to estimate timing and image noise.
    const int Repeat = 6;
    static string Label(int variant) => variant == Repeat ? "repeat" : Cases[variant];
    static readonly int[] ReturnCases = { 3, 1, 4, 5 };
    static readonly int[] Crossings = { 112, 177, 543, 608 };

    static float DistanceAt(int frame)
    {
        double scale = 6.2 / (2 * Math.Tan(Math.PI / 10));
        double near = .96 * scale / (.32 + .68 * .32), far = 1.12 * scale / .32;
        return (float)(near + (far - near) * .5 * (1 + Math.Cos(2 * Math.PI * frame / 719)));
    }

    void ReturnView(int frame, float distance)
    {
        double u = 2 * Math.PI * frame / 719;
        double a = Math.Sin(u) * 16 * Math.PI / 180;
        double e = Math.Sin(2 * u) * 4 * Math.PI / 180;
        var offset = new Vector3((float)(Math.Cos(e) * Math.Sin(a)), (float)Math.Sin(e),
                                 (float)(-Math.Cos(e) * Math.Cos(a)));
        var anchor = new Vector3(0, 2.1f, 0);
        eye.transform.position = anchor + distance * offset;
        eye.transform.LookAt(anchor, Vector3.up);
    }

    IEnumerator ReturnTest(bool capture)
    {
        for (int b = 0; b < (capture ? 1 : 4); b++)
            for (int j = 0; j < 5; j++)
            {
                int id = j < 4 ? ReturnCases[(j + b) % 4] : Repeat;
                SelectCase(id == Repeat ? 3 : id);
                for (int k = 0; k < 12; k++)
                {
                    Render(DistanceAt(0), 2.375f, false, 0);
                    yield return null;
                }
                for (int i = 0; i < 720; i++)
                {
                    if (capture && !Crossings.Any(x => Math.Abs(x - i) <= 4))
                        continue;
                    float d = DistanceAt(i), phase = 2.375f + i / 60f;
                    for (int k = 0; k < Settle; k++)
                    {
                        Render(d, phase, false, i);
                        yield return null;
                    }
                    Render(d, phase, !capture, i);
                    if (capture)
                    {
                        Capture(Label(id) + "_" + i.ToString("D3"));
                        yield return null;
                    }
                    else
                    {
                        var line = new Row { block = b,
                                             order = j,
                                             variant = id,
                                             step = i,
                                             token = slot++,
                                             distance = d,
                                             objects = MapleWitness.visible,
                                             fine = MapleWitness.fine };
                        yield return null;
                        line.triangles = triangles.LastValue;
                        rows.Add(line);
                    }
                }
            }
    }

    // Report invalid arguments and unsupported engines to the outer runner.
    IEnumerator Start()
    {
        var loop = Run();
        while (true)
        {
            object wait;
            try
            {
                if (!loop.MoveNext())
                    yield break;
                wait = loop.Current;
            }
            catch (Exception error)
            {
                Debug.LogException(error);
                Application.Quit(1);
                yield break;
            }
            yield return wait;
        }
    }

    IEnumerator Run()
    {
        Setup();
        bool pilot = Environment.GetEnvironmentVariable("REPLAY_PILOT") == "1";
        bool capture = Environment.GetEnvironmentVariable("REPLAY_IMAGES") == "1";
        for (int i = 0; i < Cases.Length; i++)
        {
            SelectCase(i);
            foreach (float d in new[] { 14, 22, 28, 36 })
            {
                Render(d, 0, false);
                yield return null;
            }
        }
        if (returning)
        {
            var replay = ReturnTest(capture);
            while (replay.MoveNext())
                yield return replay.Current;
        }
        else if (capture)
        {
            foreach (int id in new[] { 3, 1, 4, 5 })
            {
                SelectCase(id);
                for (int warm = 0; warm < 12; warm++)
                {
                    Render(14, 0, false);
                    yield return null;
                }
                for (int i = 0; i < 65 + 2; i++)
                {
                    float d = i == 0 ? 14f : i == 1 ? 36f : 25f + .1f * (i - 2);
                    for (int k = 0; k < Settle; k++)
                    {
                        Render(d, i * .075f, false);
                        yield return null;
                    }
                    Render(d, i * .075f, false);
                    Capture(Cases[id] + "_" + i.ToString("D3"));
                    yield return null;
                }
            }
        }
        else
        {
            for (int b = 0; b < (pilot ? 1 : Sweeps); b++)
                for (int j = 0; j < Cases.Length; j++)
                {
                    int id = (Order[j] + b) % Cases.Length;
                    SelectCase(id);
                    for (int k = 0; k < 12; k++)
                    {
                        Render(14, 0, false);
                        yield return null;
                    }
                    for (int i = 0; i < Count; i++)
                    {
                        float d = 14f + i * 22f / (Count - 1);
                        for (int k = 0; k < Settle; k++)
                        {
                            Render(d, i * .075f, false);
                            yield return null;
                        }
                        Render(d, i * .075f, true);
                        var line = new Row { block = b,
                                             order = j,
                                             variant = id,
                                             step = i,
                                             token = slot++,
                                             distance = d,
                                             objects = MapleWitness.visible,
                                             fine = MapleWitness.fine };
                        yield return null;
                        line.triangles = triangles.LastValue;
                        rows.Add(line);
                    }
                }
        }
        if (!capture)
        {
            for (int i = 0; i < 12; i++)
                yield return null;
            if (slot > 65535 || rows.Any(r => SampleNs(r.token) <= 0))
                throw new Exception("Invalid Metal sample");
            using var file = new StreamWriter(Path.Combine(dest, "trace.csv"));
            file.WriteLine("block,order,case,step,metres,renderers,fine,triangles,gpu_ns");
            foreach (var r in rows)
                file.WriteLine(
                    $"{r.block},{r.order},{Label(r.variant)},{r.step},{r.distance:F5},{r.objects},{r.fine},{r.triangles},{SampleNs(r.token)}");
        }
        triangles.Dispose();
        Debug.Log("REPLAY COMPLETE");
        Application.Quit();
    }
}

// Every object has exactly one renderer, one submesh and one unlit pass.
public sealed class MapleWitness : MonoBehaviour
{
    public bool near;
    public static int visible, fine;
    void OnWillRenderObject()
    {
        visible++;
        if (near)
            fine++;
    }
}
