using System.Linq;
using UnityEditor;
using UnityEngine;

// Import settings for the Blender figures and the Mixamo clips: all Humanoid,
// so every Mixamo clip retargets onto Arjuna, Krishna and the soldiers.
public class FigureImport : AssetPostprocessor
{
    static readonly string[] Looping = {
        "standing idle 01", "standing walk forward", "standing walk back", "standing walk left", "standing walk right",
        "standing run back", "standing run left", "standing run right", "Standard Run", "Breathing Idle",
        "Sword And Shield Walk", "Kneeling Idle", "Talking",
    };

    void OnPreprocessModel()
    {
        var mi = (ModelImporter)assetImporter;
        if (assetPath.Contains("/Resources/Models/"))
        {
            mi.animationType = ModelImporterAnimationType.Human;
            mi.avatarSetup = ModelImporterAvatarSetup.CreateFromThisModel;
            mi.materialImportMode = ModelImporterMaterialImportMode.None;
            mi.importAnimation = false;
            mi.importCameras = false;
            mi.importLights = false;
            mi.isReadable = assetPath.EndsWith("Soldier.fbx");   // baked for the distant hosts
            mi.importNormals = ModelImporterNormals.Import;
            mi.meshCompression = ModelImporterMeshCompression.Medium;
            mi.optimizeMeshVertices = true;
        }
        else if (assetPath.Contains("/Mixamo/"))
        {
            mi.animationType = ModelImporterAnimationType.Human;
            mi.avatarSetup = ModelImporterAvatarSetup.CreateFromThisModel;
            mi.materialImportMode = ModelImporterMaterialImportMode.None;
            mi.importAnimation = true;
            mi.animationCompression = ModelImporterAnimationCompression.Optimal;
        }
    }

    void OnPreprocessAnimation()
    {
        if (!assetPath.Contains("/Mixamo/")) return;
        var mi = (ModelImporter)assetImporter;
        string name = System.IO.Path.GetFileNameWithoutExtension(assetPath);
        var clips = mi.defaultClipAnimations;
        if (clips.Length == 0) return;
        var c = clips[0];
        c.name = name;
        c.loopTime = Looping.Contains(name);
        c.loopPose = c.loopTime;
        // in place: the game moves the figures, the clips only animate them
        c.lockRootRotation = true; c.keepOriginalOrientation = true;
        c.lockRootHeightY = true; c.keepOriginalPositionY = true;
        c.lockRootPositionXZ = true; c.keepOriginalPositionXZ = true;
        mi.clipAnimations = new[] { c };
    }
}
