// Run only inside the empty test project created by tools/engines/validate.sh.
using System;
using System.IO;
using System.Linq;
using UnityEditor;
using UnityEngine;

public static class KoyoVerifier
{
    [Serializable]
    class Stats
    {
        public int triangles, materials;
    }

    [Serializable]
    class Summary
    {
        public string version;
        public Stats source, optimized;
    }

    static Stats Read(string name, string directory)
    {
        string file = "Assets/" + name + ".fbx";
        var importer = (ModelImporter)AssetImporter.GetAtPath(file);
        importer.isReadable = true;
        importer.importAnimation = false;
        importer.meshCompression = ModelImporterMeshCompression.Off;
        importer.SaveAndReimport();

        var root = AssetDatabase.LoadAssetAtPath<GameObject>(file);
        var part = root.GetComponentsInChildren<MeshFilter>(true).Single();
        var mesh = part.sharedMesh;
        var vertices = mesh.vertices;
        int count = 0;
        using (var fileOut = File.Create(Path.Combine(directory, "unity-" + name + ".tri")))
        using (var stream = new BinaryWriter(fileOut))
        {
            for (int section = 0; section < mesh.subMeshCount; section++)
            {
                if (mesh.GetTopology(section) != MeshTopology.Triangles)
                    throw new InvalidDataException("Non-triangle section in " + name);
                var indices = mesh.GetIndices(section);
                if (mesh.GetIndexCount(section) != indices.Length)
                    throw new InvalidDataException("Incomplete Unity index data");
                count += indices.Length / 3;
                foreach (int i in indices)
                {
                    var p = part.transform.TransformPoint(vertices[i]);
                    stream.Write(-p.x);
                    stream.Write(p.y);
                    stream.Write(p.z);
                }
            }
        }
        Debug.Log($"KOYO {name} {count} triangles from {mesh.subMeshCount} sections");
        return new Stats {triangles = count, materials = mesh.subMeshCount};
    }

    public static void Run()
    {
        string directory = Path.GetFullPath(Path.Combine(Application.dataPath, "..", "..", "reports"));
        var report = new Summary {
            version = Application.unityVersion,
            source = Read("source", directory),
            optimized = Read("optimized", directory)
        };
        File.WriteAllText(Path.Combine(directory, "unity.json"), JsonUtility.ToJson(report, true));
    }
}
