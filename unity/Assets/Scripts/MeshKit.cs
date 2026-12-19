using System.Collections.Generic;
using UnityEngine;

/// <summary>Builds simple vertex-coloured meshes in code (boxes, tubes, discs) and joins them.</summary>
public class MeshKit
{
    readonly List<Vector3> v = new();
    readonly List<Vector3> n = new();
    readonly List<Color> c = new();
    readonly List<int> t = new();

    public void Box(Vector3 centre, Vector3 size, Quaternion rot, Color col)
    {
        Vector3 h = size * 0.5f;
        Vector3[] dirs = { Vector3.right, Vector3.left, Vector3.up, Vector3.down, Vector3.forward, Vector3.back };
        foreach (var d in dirs)
        {
            Vector3 a = d.x != 0 ? Vector3.up : Vector3.right;
            Vector3 b = Vector3.Cross(d, a);
            int i0 = v.Count;
            for (int k = 0; k < 4; k++)
            {
                float sa = (k == 0 || k == 3) ? -1 : 1, sb = (k < 2) ? -1 : 1;
                Vector3 p = Vector3.Scale(d + a * sa + b * sb, h);
                v.Add(centre + rot * p); n.Add(rot * d); c.Add(col);
            }
            t.Add(i0); t.Add(i0 + 2); t.Add(i0 + 1); t.Add(i0); t.Add(i0 + 3); t.Add(i0 + 2);
        }
    }

    /// <summary>A tube from a to b (radius ra at a, rb at b).</summary>
    public void Tube(Vector3 a, Vector3 b, float ra, float rb, Color col, int sides = 8)
    {
        Vector3 axis = (b - a).normalized;
        Vector3 u = Vector3.Cross(axis, Mathf.Abs(axis.y) < 0.9f ? Vector3.up : Vector3.right).normalized;
        Vector3 w = Vector3.Cross(axis, u);
        int i0 = v.Count;
        for (int s = 0; s <= sides; s++)
        {
            float ang = s * Mathf.PI * 2 / sides;
            Vector3 d = u * Mathf.Cos(ang) + w * Mathf.Sin(ang);
            v.Add(a + d * ra); n.Add(d); c.Add(col);
            v.Add(b + d * rb); n.Add(d); c.Add(col);
        }
        for (int s = 0; s < sides; s++)
        {
            int k = i0 + s * 2;
            t.Add(k); t.Add(k + 1); t.Add(k + 2); t.Add(k + 1); t.Add(k + 3); t.Add(k + 2);
        }
    }

    /// <summary>A ring (torus-like band) lying in the plane with the given normal: a chariot wheel's rim.</summary>
    public void Ring(Vector3 centre, Vector3 normal, float radius, float thick, float width, Color col, int seg = 24)
    {
        Vector3 u = Vector3.Cross(normal, Mathf.Abs(normal.y) < 0.9f ? Vector3.up : Vector3.right).normalized;
        Vector3 w = Vector3.Cross(normal, u);
        for (int s = 0; s < seg; s++)
        {
            float a0 = s * Mathf.PI * 2 / seg, a1 = (s + 1) * Mathf.PI * 2 / seg;
            Vector3 p0 = centre + (u * Mathf.Cos(a0) + w * Mathf.Sin(a0)) * radius;
            Vector3 p1 = centre + (u * Mathf.Cos(a1) + w * Mathf.Sin(a1)) * radius;
            Box((p0 + p1) * 0.5f, new Vector3(width, thick, (p1 - p0).magnitude * 1.05f),
                Quaternion.LookRotation(p1 - p0, (p0 + p1) * 0.5f - centre), col);
        }
    }

    /// <summary>A flat quad facing +normal (double-sided by adding both windings).</summary>
    public void Quad(Vector3 p0, Vector3 p1, Vector3 p2, Vector3 p3, Color col)
    {
        Vector3 nn = Vector3.Cross(p1 - p0, p3 - p0).normalized;
        int i0 = v.Count;
        v.Add(p0); v.Add(p1); v.Add(p2); v.Add(p3);
        for (int k = 0; k < 4; k++) { n.Add(nn); c.Add(col); }
        t.Add(i0); t.Add(i0 + 1); t.Add(i0 + 2); t.Add(i0); t.Add(i0 + 2); t.Add(i0 + 3);
        t.Add(i0); t.Add(i0 + 2); t.Add(i0 + 1); t.Add(i0); t.Add(i0 + 3); t.Add(i0 + 2);
    }

    public Mesh Build(string name)
    {
        var m = new Mesh { name = name };
        if (v.Count > 65000) m.indexFormat = UnityEngine.Rendering.IndexFormat.UInt32;
        m.SetVertices(v); m.SetNormals(n); m.SetColors(c); m.SetTriangles(t, 0);
        m.RecalculateBounds();
        return m;
    }

    public static GameObject Object(string name, Mesh mesh, Material mat, Transform parent = null, bool shadows = true)
    {
        var go = new GameObject(name);
        if (parent) go.transform.SetParent(parent, false);
        go.AddComponent<MeshFilter>().sharedMesh = mesh;
        var r = go.AddComponent<MeshRenderer>();
        r.sharedMaterial = mat;
        r.shadowCastingMode = shadows ? UnityEngine.Rendering.ShadowCastingMode.On : UnityEngine.Rendering.ShadowCastingMode.Off;
        return go;
    }
}
