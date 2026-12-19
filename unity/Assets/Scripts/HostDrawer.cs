using UnityEngine;

/// <summary>Draws the far-off hosts each frame with GPU instancing.</summary>
public class HostDrawer : MonoBehaviour
{
    MaterialPropertyBlock[] blocks;
    void Start()
    {
        blocks = new MaterialPropertyBlock[World.HostBatches.Count];
        for (int i = 0; i < blocks.Length; i++)
        {
            blocks[i] = new MaterialPropertyBlock();
            blocks[i].SetVectorArray("_InstTint", World.HostTints[i]);
        }
    }
    void Update()
    {
        if (World.HostMesh == null) return;
        for (int i = 0; i < World.HostBatches.Count; i++)
            Graphics.DrawMeshInstanced(World.HostMesh, 0, Mats.Figure, World.HostBatches[i], World.HostBatches[i].Length, blocks[i],
                UnityEngine.Rendering.ShadowCastingMode.Off, true);
    }
}
