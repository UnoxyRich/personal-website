using System;
using UnityEditor;
using UnityEditor.Build.Reporting;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.SceneManagement;
public static class BuildWind
{
    public static void Player()
    {
        var scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);
        new GameObject("MapleReplay").AddComponent<MapleReplay>();
        EditorSceneManager.SaveScene(scene, "Assets/Replay.unity");
        PlayerSettings.enableFrameTimingStats = true;
        PlayerSettings.runInBackground = true;
        PlayerSettings.fullScreenMode = FullScreenMode.Windowed;
        PlayerSettings.defaultScreenWidth = 960;
        PlayerSettings.defaultScreenHeight = 540;
        PlayerSettings.companyName = "UnoxyRich";
        PlayerSettings.productName = "MapleReplay";
        var info = BuildPipeline.BuildPlayer(new[] { "Assets/Replay.unity" }, "Build/MapleReplay.app",
                                             BuildTarget.StandaloneOSX, BuildOptions.Development);
        if (info.summary.result != BuildResult.Succeeded)
            throw new Exception(info.summary.result.ToString());
    }
}
