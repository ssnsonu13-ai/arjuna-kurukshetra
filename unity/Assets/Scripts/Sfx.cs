using System.Collections.Generic;
using UnityEngine;

/// <summary>Sounds made in code at start: the bow's twang, the arrow's hiss, blows, the conch, the wind.</summary>
public static class Sfx
{
    static readonly Dictionary<string, AudioClip> clips = new();
    static AudioSource[] pool;
    static int next;
    static AudioSource wind;
    const int Rate = 22050;

    static AudioClip Make(string name, float secs, System.Func<float, System.Random, float> f)
    {
        int n = (int)(secs * Rate);
        var d = new float[n];
        var rnd = new System.Random(name.GetHashCode());
        for (int i = 0; i < n; i++) d[i] = Mathf.Clamp(f(i / (float)Rate, rnd), -1, 1);
        var c = AudioClip.Create(name, n, 1, Rate, false);
        c.SetData(d, 0);
        return c;
    }

    static float Noise(System.Random r) => (float)r.NextDouble() * 2 - 1;

    public static void Init(Transform parent)
    {
        if (pool != null) return;
        float lp = 0;
        clips["loose"] = Make("loose", 0.5f, (t, r) =>
            Mathf.Sin(2 * Mathf.PI * 110 * t * (1 + 0.4f * Mathf.Exp(-t * 30))) * Mathf.Exp(-t * 9) * 0.7f
            + Noise(r) * Mathf.Exp(-t * 14) * 0.25f);
        clips["draw"] = Make("draw", 0.45f, (t, r) => { lp += (Noise(r) - lp) * 0.08f; return lp * Mathf.Sin(Mathf.PI * t / 0.45f) * 1.6f; });
        clips["hit"] = Make("hit", 0.25f, (t, r) => { lp += (Noise(r) - lp) * 0.25f; return lp * Mathf.Exp(-t * 22) * 1.4f + Mathf.Sin(2 * Mathf.PI * 90 * t) * Mathf.Exp(-t * 25) * 0.5f; });
        clips["thud"] = Make("thud", 0.2f, (t, r) => { lp += (Noise(r) - lp) * 0.15f; return lp * Mathf.Exp(-t * 30) * 1.2f; });
        clips["clang"] = Make("clang", 0.6f, (t, r) =>
            (Mathf.Sin(2 * Mathf.PI * 820 * t) + 0.6f * Mathf.Sin(2 * Mathf.PI * 1310 * t) + 0.4f * Mathf.Sin(2 * Mathf.PI * 2170 * t)) * Mathf.Exp(-t * 9) * 0.3f + Noise(r) * Mathf.Exp(-t * 40) * 0.4f);
        clips["clash"] = Make("clash", 0.4f, (t, r) =>
            (Mathf.Sin(2 * Mathf.PI * 1040 * t) + 0.7f * Mathf.Sin(2 * Mathf.PI * 1680 * t)) * Mathf.Exp(-t * 14) * 0.3f + Noise(r) * Mathf.Exp(-t * 25) * 0.45f);
        clips["hurt"] = Make("hurt", 0.3f, (t, r) => { lp += (Noise(r) - lp) * 0.1f; return lp * Mathf.Exp(-t * 12) * 1.3f + Mathf.Sin(2 * Mathf.PI * 70 * t) * Mathf.Exp(-t * 10) * 0.6f; });
        // the conch: a low, rising, breathy horn
        clips["conch"] = Make("conch", 3.2f, (t, r) =>
        {
            float env = Mathf.Clamp01(t / 0.35f) * Mathf.Clamp01((3.2f - t) / 0.8f);
            float f0 = 196 * (1 + 0.03f * Mathf.Clamp01(t / 0.6f)) * (1 + 0.004f * Mathf.Sin(t * 30));
            float s = Mathf.Sin(2 * Mathf.PI * f0 * t) + 0.55f * Mathf.Sin(4 * Mathf.PI * f0 * t) + 0.3f * Mathf.Sin(6 * Mathf.PI * f0 * t) + 0.12f * Mathf.Sin(8 * Mathf.PI * f0 * t);
            return (s * 0.32f + Noise(r) * 0.04f) * env;
        });
        clips["wind"] = Make("wind", 6f, (t, r) => { lp += (Noise(r) - lp) * 0.02f; return lp * (0.8f + 0.2f * Mathf.Sin(t * Mathf.PI / 3)) * 2.2f; });

        pool = new AudioSource[12];
        for (int i = 0; i < pool.Length; i++)
        {
            pool[i] = new GameObject("sfx" + i).AddComponent<AudioSource>();
            pool[i].transform.SetParent(parent);
            pool[i].playOnAwake = false;
        }
        wind = new GameObject("wind").AddComponent<AudioSource>();
        wind.transform.SetParent(parent);
        wind.clip = clips["wind"]; wind.loop = true; wind.volume = 0.18f;
    }

    public static void StartAmbience() { if (wind && !wind.isPlaying) wind.Play(); }

    public static void Play(string name, float vol, Vector3? at = null)
    {
        if (pool == null || !clips.TryGetValue(name, out var c)) return;
        var s = pool[next++ % pool.Length];
        s.clip = c;
        s.pitch = 0.94f + Random.value * 0.12f;
        float v = vol;
        if (at.HasValue && Camera.main) v *= Mathf.Clamp01(1.4f - Vector3.Distance(at.Value, Camera.main.transform.position) / 45f);
        s.volume = v;
        s.Play();
    }
}
