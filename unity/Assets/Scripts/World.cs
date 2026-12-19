using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;

/// <summary>Kurukshetra: the dusty plain, the sky, the light, the two hosts drawn up far off, and Krishna's chariot.</summary>
public static class World
{
    public const float Size = 520f;

    /// <summary>Height of the plain: long low swells, nearly flat where the fighting is.</summary>
    public static float Height(float x, float z)
    {
        float r = Mathf.Sqrt(x * x + z * z);
        float far = Mathf.Clamp01((r - 40f) / 160f);
        return (Mathf.PerlinNoise(x * 0.012f + 3.1f, z * 0.012f + 7.7f) - 0.5f) * (0.6f + 7f * far)
             + (Mathf.PerlinNoise(x * 0.06f, z * 0.06f) - 0.5f) * 0.25f;
    }

    public static Vector3 OnGround(float x, float z) => new Vector3(x, Height(x, z), z);

    public static Transform Build()
    {
        var root = new GameObject("World").transform;
        Ground(root);
        Sky(root);
        Light();
        Hosts(root);
        Banners(root);
        return root;
    }

    static void Ground(Transform root)
    {
        int n = 140;
        var v = new Vector3[(n + 1) * (n + 1)];
        var c = new Color[v.Length];
        Color dust = Mats.Hex(0xb89a66), dark = Mats.Hex(0x8a6f47), light = Mats.Hex(0xd6bd8a), grass = Mats.Hex(0x9a9552);
        for (int j = 0; j <= n; j++)
            for (int i = 0; i <= n; i++)
            {
                // denser in the middle, where the player fights
                float u = (i / (float)n) * 2 - 1, w = (j / (float)n) * 2 - 1;
                float x = Mathf.Sign(u) * u * u * Size * 0.5f, z = Mathf.Sign(w) * w * w * Size * 0.5f;
                v[j * (n + 1) + i] = new Vector3(x, Height(x, z), z);
                float k = Mathf.PerlinNoise(x * 0.05f + 11, z * 0.05f + 5);
                float g = Mathf.PerlinNoise(x * 0.02f + 40, z * 0.02f + 9);
                Color col = Color.Lerp(dark, light, k);
                col = Color.Lerp(col, dust, 0.35f);
                if (g > 0.62f) col = Color.Lerp(col, grass, Mathf.Clamp01((g - 0.62f) * 4f) * 0.6f);
                // the trampled ground where the hosts meet
                float lane = Mathf.Exp(-x * x / (2 * 30f * 30f));
                col = Color.Lerp(col, dark, lane * 0.18f);
                c[j * (n + 1) + i] = col;
            }
        var t = new int[n * n * 6];
        int q = 0;
        for (int j = 0; j < n; j++)
            for (int i = 0; i < n; i++)
            {
                int a = j * (n + 1) + i;
                t[q++] = a; t[q++] = a + n + 1; t[q++] = a + 1;
                t[q++] = a + 1; t[q++] = a + n + 1; t[q++] = a + n + 2;
            }
        var m = new Mesh { name = "Kurukshetra", indexFormat = IndexFormat.UInt32 };
        m.vertices = v; m.colors = c; m.triangles = t;
        m.RecalculateNormals(); m.RecalculateBounds();
        var go = MeshKit.Object("Ground", m, Mats.Ground, root, false);
        go.GetComponent<MeshRenderer>().receiveShadows = true;
    }

    static void Sky(Transform root)
    {
        // an inverted dome with the dusty evening sky in its vertex colours
        int seg = 32, rings = 12;
        var v = new List<Vector3>(); var c = new List<Color>(); var t = new List<int>();
        Color zen = Mats.Hex(0x6f8fb4), mid = Mats.Hex(0xe7b88a), hor = Mats.Hex(0xf2cf9a), sun = Mats.Hex(0xffe2a8);
        Vector3 sunDir = Quaternion.Euler(-12, 210, 0) * Vector3.forward;
        for (int r = 0; r <= rings; r++)
        {
            float el = Mathf.Lerp(-0.15f, Mathf.PI / 2, r / (float)rings);
            for (int s = 0; s <= seg; s++)
            {
                float az = s * Mathf.PI * 2 / seg;
                Vector3 d = new Vector3(Mathf.Cos(el) * Mathf.Cos(az), Mathf.Sin(el), Mathf.Cos(el) * Mathf.Sin(az));
                v.Add(d * 900f);
                float h = Mathf.Clamp01(d.y);
                Color col = h < 0.25f ? Color.Lerp(hor, mid, h / 0.25f) : Color.Lerp(mid, zen, Mathf.Pow((h - 0.25f) / 0.75f, 0.7f));
                float glow = Mathf.Pow(Mathf.Clamp01(Vector3.Dot(d, -sunDir)), 6);
                c.Add(Color.Lerp(col, sun, glow * 0.8f));
            }
        }
        for (int r = 0; r < rings; r++)
            for (int s = 0; s < seg; s++)
            {
                int a = r * (seg + 1) + s;
                t.Add(a); t.Add(a + 1); t.Add(a + seg + 1);
                t.Add(a + 1); t.Add(a + seg + 2); t.Add(a + seg + 1);
            }
        var m = new Mesh { name = "Sky" };
        m.SetVertices(v); m.SetColors(c); m.SetTriangles(t, 0); m.RecalculateNormals();
        m.bounds = new Bounds(Vector3.zero, Vector3.one * 2000);
        var go = MeshKit.Object("Sky", m, Mats.Sky, root, false);
        go.GetComponent<MeshRenderer>().receiveShadows = false;
        go.AddComponent<FollowCameraXZ>();
    }

    static void Light()
    {
        var sun = new GameObject("Sun").AddComponent<Light>();
        sun.type = LightType.Directional;
        sun.color = Mats.Hex(0xffe0b0);
        sun.intensity = 1.35f;
        sun.shadows = LightShadows.Soft;
        sun.shadowStrength = 0.85f;
        sun.transform.rotation = Quaternion.Euler(32, 30, 0);
        RenderSettings.sun = sun;
        RenderSettings.ambientMode = AmbientMode.Trilight;
        RenderSettings.ambientSkyColor = Mats.Hex(0x8fa6c4) * 0.9f;
        RenderSettings.ambientEquatorColor = Mats.Hex(0xc9a57a) * 0.8f;
        RenderSettings.ambientGroundColor = Mats.Hex(0x6b5638) * 0.7f;
        RenderSettings.fog = true;
        RenderSettings.fogMode = FogMode.Linear;
        RenderSettings.fogColor = Mats.Hex(0xe2c193);
        RenderSettings.fogStartDistance = 45f;
        RenderSettings.fogEndDistance = 520f;
    }

    // ---- the two hosts, drawn far off as instanced still figures
    public static readonly List<Matrix4x4[]> HostBatches = new();
    public static readonly List<Vector4[]> HostTints = new();
    public static Mesh HostMesh;

    static void Hosts(Transform root)
    {
        // a soldier baked in his standing pose
        var src = Object.Instantiate(Resources.Load<GameObject>("Models/Soldier"));
        var smr = src.GetComponentInChildren<SkinnedMeshRenderer>();
        HostMesh = new Mesh();
        smr.BakeMesh(HostMesh, true);
        Object.Destroy(src);

        var mats = new List<Matrix4x4>(); var tints = new List<Vector4>();
        var rnd = new System.Random(7);
        float R() => (float)rnd.NextDouble();
        Color kaurava = Mats.Hex(0xc9a080), pandava = Mats.Hex(0xb4c2d8);
        void Rank(float z0, float z1, float half, float step, Color tint, float faceYaw)
        {
            for (float z = z0; z < z1; z += step)
                for (float x = -half; x <= half; x += step)
                {
                    float px = x + (R() - 0.5f) * step * 0.7f, pz = z + (R() - 0.5f) * step * 0.7f;
                    var pos = OnGround(px, pz);
                    var s = 0.92f + R() * 0.16f;
                    mats.Add(Matrix4x4.TRS(pos, Quaternion.Euler(0, faceYaw + (R() - 0.5f) * 30, 0), Vector3.one * s));
                    tints.Add((Vector4)(tint * (0.85f + R() * 0.3f)));
                }
        }
        Rank(95, 150, 120, 2.6f, kaurava, 180);   // the Kauravas, to the north
        Rank(-110, -38, 110, 2.8f, pandava, 0);   // the Pandavas, behind Arjuna
        for (int i = 0; i < mats.Count; i += 1023)
        {
            int n = Mathf.Min(1023, mats.Count - i);
            HostBatches.Add(mats.GetRange(i, n).ToArray());
            HostTints.Add(tints.GetRange(i, n).ToArray());
        }
        root.gameObject.AddComponent<HostDrawer>();
    }

    static void Banners(Transform root)
    {
        var kit = new MeshKit();
        var rnd = new System.Random(3);
        Color[] cols = { Mats.Hex(0x9a1f24), Mats.Hex(0xf08a24), Mats.Hex(0xe6b84a), Mats.Hex(0x27356b), Mats.Hex(0xf2ede0) };
        void Pole(float x, float z)
        {
            var b = OnGround(x, z);
            float h = 6f + (float)rnd.NextDouble() * 3f;
            kit.Tube(b, b + Vector3.up * h, 0.07f, 0.05f, Mats.Hex(0x4a321d), 5);
            var col = cols[rnd.Next(cols.Length)];
            Vector3 top = b + Vector3.up * h;
            kit.Quad(top, top + new Vector3(1.6f, -0.2f, 0), top + new Vector3(1.5f, -1.1f, 0), top + new Vector3(0, -1.0f, 0), col);
        }
        for (int i = 0; i < 40; i++) Pole(-110 + i * 5.6f + (float)rnd.NextDouble() * 3, 92 + (float)rnd.NextDouble() * 50);
        for (int i = 0; i < 36; i++) Pole(-100 + i * 5.7f + (float)rnd.NextDouble() * 3, -36 - (float)rnd.NextDouble() * 60);
        MeshKit.Object("Banners", kit.Build("banners"), Mats.Prop, root, false);
    }

    /// <summary>Krishna's chariot: a high car on two great wheels, Hanuman's banner above it.</summary>
    public static GameObject Chariot(Vector3 at, float yaw)
    {
        var kit = new MeshKit();
        Color wood = Mats.Hex(0x6b4a2c), dark = Mats.Hex(0x4a321d), gold = Mats.Hex(0xe6b84a), saffron = Mats.Hex(0xf08a24), white = Mats.Hex(0xf2ede0);
        float axle = 0.95f;
        foreach (float sx in new[] { -1.15f, 1.15f })
        {
            var hub = new Vector3(sx, axle, 0);
            kit.Ring(hub, Vector3.right, 0.92f, 0.12f, 0.14f, dark, 28);
            kit.Ring(hub, Vector3.right, 0.8f, 0.04f, 0.16f, gold, 28);
            for (int s = 0; s < 12; s++)
            {
                float a = s * Mathf.PI / 6;
                kit.Tube(hub, hub + new Vector3(0, Mathf.Cos(a), Mathf.Sin(a)) * 0.86f, 0.035f, 0.03f, wood, 5);
            }
            kit.Tube(hub - Vector3.right * 0.12f * Mathf.Sign(sx), hub + Vector3.right * 0.16f * Mathf.Sign(sx), 0.11f, 0.11f, gold, 8);
        }
        kit.Tube(new Vector3(-1.3f, axle, 0), new Vector3(1.3f, axle, 0), 0.06f, 0.06f, dark, 6);
        kit.Box(new Vector3(0, 1.12f, 0), new Vector3(1.9f, 0.14f, 2.1f), Quaternion.identity, wood);
        kit.Box(new Vector3(0, 1.48f, -1.02f), new Vector3(1.9f, 0.6f, 0.08f), Quaternion.identity, wood);
        kit.Box(new Vector3(-0.95f, 1.42f, 0), new Vector3(0.08f, 0.5f, 2.1f), Quaternion.identity, wood);
        kit.Box(new Vector3(0.95f, 1.42f, 0), new Vector3(0.08f, 0.5f, 2.1f), Quaternion.identity, wood);
        kit.Box(new Vector3(0, 1.75f, -1.02f), new Vector3(1.95f, 0.06f, 0.12f), Quaternion.identity, gold);
        kit.Box(new Vector3(0, 1.69f, 1.05f), new Vector3(1.95f, 0.06f, 0.1f), Quaternion.identity, gold);
        // the pole to the yoke
        kit.Tube(new Vector3(0, 1.05f, -1.05f), new Vector3(0, 1.25f, -4.6f), 0.08f, 0.06f, dark, 6);
        kit.Box(new Vector3(0, 1.3f, -4.6f), new Vector3(2.6f, 0.09f, 0.1f), Quaternion.identity, wood);
        // the standard: Hanuman's banner
        kit.Tube(new Vector3(0.7f, 1.2f, 0.9f), new Vector3(0.7f, 6.4f, 0.9f), 0.06f, 0.045f, dark, 6);
        Vector3 top = new Vector3(0.7f, 6.3f, 0.9f);
        kit.Quad(top, top + new Vector3(0, -0.15f, 1.7f), top + new Vector3(0, -1.2f, 1.55f), top + new Vector3(0, -1.1f, 0), saffron);
        kit.Box(top + new Vector3(0, -0.6f, 0.75f), new Vector3(0.03f, 0.5f, 0.4f), Quaternion.identity, Mats.Hex(0x9a1f24));
        kit.Box(new Vector3(0, 1.21f, 0.3f), new Vector3(1.6f, 0.04f, 1.2f), Quaternion.identity, white);
        // four white horses at the yoke, facing out along the pole (-Z)
        Color coat = Mats.Hex(0xeeeae0), shade = Mats.Hex(0xc9c3b4), hoof = Mats.Hex(0x2a221c), mane = Mats.Hex(0xd8d2c4), harness = Mats.Hex(0x9a1f24);
        foreach (float hx in new[] { -1.05f, -0.35f, 0.35f, 1.05f })
        {
            float z0 = -5.85f;
            Vector3 chest = new Vector3(hx, 1.38f, z0 - 0.8f), rump = new Vector3(hx, 1.36f, z0 + 0.8f);
            kit.Tube(rump, chest, 0.27f, 0.3f, coat, 10);
            kit.Tube(rump + new Vector3(0, 0, 0.08f), rump - new Vector3(0, 0, 0.3f), 0.2f, 0.29f, coat, 10);
            kit.Tube(chest + new Vector3(0, 0.05f, 0.15f), chest + new Vector3(0, 0, -0.22f), 0.29f, 0.2f, coat, 10);
            Vector3 neckTop = chest + new Vector3(0, 0.72f, -0.38f);
            kit.Tube(chest + new Vector3(0, 0.1f, 0.05f), neckTop, 0.2f, 0.12f, coat, 8);
            kit.Box(neckTop + new Vector3(0, -0.28f, 0.2f), new Vector3(0.05f, 0.6f, 0.16f), Quaternion.Euler(-30, 0, 0), mane);
            Vector3 muzzle = neckTop + new Vector3(0, -0.32f, -0.42f);
            kit.Tube(neckTop + new Vector3(0, 0.04f, 0.04f), muzzle, 0.13f, 0.08f, coat, 8);
            kit.Tube(neckTop + new Vector3(0.06f, 0.06f, 0.06f), neckTop + new Vector3(0.07f, 0.2f, 0.1f), 0.03f, 0.01f, shade, 4);
            kit.Tube(neckTop + new Vector3(-0.06f, 0.06f, 0.06f), neckTop + new Vector3(-0.07f, 0.2f, 0.1f), 0.03f, 0.01f, shade, 4);
            kit.Tube(neckTop + new Vector3(0, -0.06f, -0.05f), neckTop + new Vector3(0, -0.12f, -0.2f), 0.14f, 0.12f, harness, 8);
            foreach (float lz in new[] { z0 - 0.62f, z0 + 0.62f })
                foreach (float lx in new[] { -0.15f, 0.15f })
                {
                    Vector3 hip = new Vector3(hx + lx, 1.2f, lz), knee = new Vector3(hx + lx, 0.62f, lz + (lz > z0 ? 0.06f : -0.02f)), foot = new Vector3(hx + lx, 0.08f, lz);
                    kit.Tube(hip, knee, 0.1f, 0.055f, coat, 6);
                    kit.Tube(knee, foot, 0.05f, 0.045f, shade, 6);
                    kit.Tube(foot, foot - new Vector3(0, 0.08f, 0), 0.06f, 0.065f, hoof, 6);
                }
            kit.Tube(rump + new Vector3(0, 0.08f, 0.3f), rump + new Vector3(0, -0.6f, 0.55f), 0.07f, 0.035f, mane, 6);
            kit.Box(new Vector3(hx, 1.69f, z0 - 0.35f), new Vector3(0.5f, 0.06f, 0.5f), Quaternion.identity, harness);
        }
        // traces from the yoke to each horse's collar
        foreach (float hx in new[] { -1.05f, -0.35f, 0.35f, 1.05f })
            kit.Tube(new Vector3(hx * 0.6f, 1.3f, -4.6f), new Vector3(hx, 1.55f, -5.05f), 0.02f, 0.02f, dark, 4);
        var go = MeshKit.Object("Chariot", kit.Build("chariot"), Mats.Prop);
        go.transform.SetPositionAndRotation(at, Quaternion.Euler(0, yaw, 0));
        return go;
    }
}
