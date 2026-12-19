using System.Collections.Generic;
using UnityEngine;

/// <summary>Arjuna's arrows in flight: gravity, a hit test against the soldiers, and arrows left standing in the ground.</summary>
public class Arrows : MonoBehaviour
{
    class Shaft { public Transform t; public Vector3 vel; public float dmg, life; public bool flying; public Transform stuckTo; public Vector3 stuckLocal; public Quaternion stuckRot; }
    readonly List<Shaft> all = new();
    Mesh mesh;
    public static Arrows I;

    void Awake()
    {
        I = this;
        var kit = new MeshKit();
        kit.Tube(new Vector3(0, 0, -0.45f), new Vector3(0, 0, 0.42f), 0.008f, 0.008f, Mats.Hex(0xcdb36a), 4);
        kit.Tube(new Vector3(0, 0, 0.42f), new Vector3(0, 0, 0.5f), 0.016f, 0.001f, Mats.Hex(0x5b5f66), 4);
        Color fl = Mats.Hex(0xf2ede0);
        kit.Quad(new Vector3(0, 0, -0.44f), new Vector3(0, 0, -0.3f), new Vector3(0, 0.035f, -0.32f), new Vector3(0, 0.035f, -0.44f), fl);
        kit.Quad(new Vector3(0, 0, -0.44f), new Vector3(0, 0, -0.3f), new Vector3(0.03f, -0.018f, -0.32f), new Vector3(0.03f, -0.018f, -0.44f), fl);
        kit.Quad(new Vector3(0, 0, -0.44f), new Vector3(0, 0, -0.3f), new Vector3(-0.03f, -0.018f, -0.32f), new Vector3(-0.03f, -0.018f, -0.44f), fl);
        mesh = kit.Build("arrow");
    }

    public void Loose(Vector3 from, Vector3 dir, float draw)
    {
        Shaft s = all.Find(a => !a.flying && a.life <= 0);
        if (s == null)
        {
            if (all.Count >= 48) { s = all[0]; all.RemoveAt(0); all.Add(s); }
            else { s = new Shaft { t = MeshKit.Object("Arrow", mesh, Mats.Prop, transform, false).transform }; all.Add(s); }
        }
        s.t.gameObject.SetActive(true);
        s.t.SetParent(transform, true);
        s.stuckTo = null;
        s.t.position = from;
        s.vel = dir.normalized * Mathf.Lerp(30f, 72f, draw);
        s.t.rotation = Quaternion.LookRotation(s.vel);
        s.dmg = Mathf.Lerp(22f, 100f, draw * draw);
        s.flying = true; s.life = 8;
        Sfx.Play("loose", 0.5f + 0.4f * draw);
    }

    void Update()
    {
        float dt = Time.deltaTime;
        foreach (var s in all)
        {
            if (s.life <= 0) continue;
            if (!s.flying)
            {
                s.life -= dt;
                if (s.stuckTo) s.t.SetPositionAndRotation(s.stuckTo.TransformPoint(s.stuckLocal), s.stuckTo.rotation * s.stuckRot);
                if (s.life <= 0) s.t.gameObject.SetActive(false);
                continue;
            }
            Vector3 a = s.t.position;
            s.vel += Physics.gravity * 0.55f * dt;
            Vector3 b = a + s.vel * dt;
            // soldiers
            var hit = Soldier.HitTest(a, b, out Vector3 at, out Transform bone);
            if (hit != null)
            {
                hit.TakeArrow(s.dmg, s.vel);
                s.flying = false; s.life = 4;
                s.t.position = at;
                if (bone) { s.stuckTo = bone; s.stuckLocal = bone.InverseTransformPoint(at); s.stuckRot = Quaternion.Inverse(bone.rotation) * s.t.rotation; }
                continue;
            }
            float g = World.Height(b.x, b.z);
            if (b.y <= g)
            {
                float k = (a.y - World.Height(a.x, a.z)) / Mathf.Max(1e-4f, (a.y - World.Height(a.x, a.z)) - (b.y - g));
                s.t.position = Vector3.Lerp(a, b, Mathf.Clamp01(k)) + s.vel.normalized * 0.25f;
                s.flying = false; s.life = 10;
                Sfx.Play("thud", 0.25f, s.t.position);
                continue;
            }
            s.t.position = b;
            s.t.rotation = Quaternion.LookRotation(s.vel);
            s.life -= dt;
            if (s.life <= 0) { s.flying = false; s.t.gameObject.SetActive(false); }
        }
    }

    public void Clear() { foreach (var s in all) { s.flying = false; s.life = 0; s.t.gameObject.SetActive(false); } }
}
