using UnityEngine;

// Builds the whole game from code when the (empty) scene loads.
public static class Boot
{
    [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.AfterSceneLoad)]
    static void Start()
    {
        var go = new GameObject("Game");
        go.AddComponent<GameRoot>();
    }
}
