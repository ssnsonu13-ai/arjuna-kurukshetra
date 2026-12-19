using System.Collections.Generic;
using UnityEngine;

/// <summary>A Kaurava foot-soldier: advances on Arjuna, cuts when close, falls to his arrows.</summary>
public class Soldier : MonoBehaviour
{
    public static readonly List<Soldier> Alive = new();
    public Animator Anim;
    public float Health = 50, MaxHealth = 50, Damage = 9, Reach = 1.7f;
    public bool Champion;
    public bool Dead;
    float attackT = -1, stagger, deadT, yaw, strideSpeed, thinkT;
    Transform chest, hips;
    Vector3 vel;
    static Player target;

    public static void SetTarget(Player p) => target = p;

    public void Init(bool champion)
    {
        Champion = champion;
        if (champion) { MaxHealth = Health = 320; Damage = 18; Reach = 2.1f; transform.localScale = Vector3.one * 1.18f; }
        chest = Anim.GetBoneTransform(HumanBodyBones.Chest) ?? transform;
        hips = Anim.GetBoneTransform(HumanBodyBones.Hips) ?? transform;
        yaw = transform.eulerAngles.y;
        thinkT = Random.value;
        Alive.Add(this);
    }

    void OnDestroy() => Alive.Remove(this);

    public void TakeArrow(float dmg, Vector3 dir)
    {
        if (Dead) return;
        Health -= dmg;
        Sfx.Play(Champion ? "clang" : "hit", 0.7f, transform.position);
        Hud.I?.HitMark(Health <= 0);
        if (Health <= 0)
        {
            Dead = true; Alive.Remove(this); deadT = 0;
            Anim.SetTrigger("Die");
            GameRoot.I?.SoldierFell(this);
        }
        else
        {
            if (!Champion || dmg > 60) { Anim.SetTrigger("Hit"); stagger = Champion ? 0.35f : 0.6f; attackT = -1; }
            transform.position -= Vector3.ProjectOnPlane(-dir.normalized, Vector3.up) * 0.15f;
        }
    }

    /// <summary>First soldier an arrow passing from a to b strikes.</summary>
    public static Soldier HitTest(Vector3 a, Vector3 b, out Vector3 at, out Transform bone)
    {
        Soldier best = null; float bestT = 2; at = b; bone = null;
        Vector3 ab = b - a; float len2 = Mathf.Max(1e-6f, ab.sqrMagnitude);
        foreach (var s in Alive)
        {
            float sc = s.transform.localScale.y;
            Vector3 c0 = s.transform.position + Vector3.up * 0.35f * sc, c1 = s.transform.position + Vector3.up * 1.7f * sc;
            // closest approach of the arrow's step to the body's upright line
            for (int k = 0; k <= 6; k++)
            {
                Vector3 p = Vector3.Lerp(c0, c1, k / 6f);
                float t = Mathf.Clamp01(Vector3.Dot(p - a, ab) / len2);
                Vector3 q = a + ab * t;
                if ((q - p).sqrMagnitude < 0.33f * 0.33f * sc * sc && t < bestT)
                {
                    bestT = t; best = s; at = q; bone = k >= 4 ? s.chest : s.hips;
                }
            }
        }
        return best;
    }

    void Update()
    {
        float dt = Time.deltaTime;
        if (Dead)
        {
            deadT += dt;
            if (deadT > 5) transform.position += Vector3.down * dt * 0.4f;
            if (deadT > 8) Destroy(gameObject);
            return;
        }
        if (target == null) return;
        Vector3 to = target.transform.position - transform.position; to.y = 0;
        float d = to.magnitude;
        stagger -= dt;

        // attack
        if (attackT >= 0)
        {
            float before = attackT;
            attackT += dt;
            float strike = Champion ? 0.95f : 0.55f;
            if (before < strike && attackT >= strike && d < Reach + 0.6f && !target.Dead)
            {
                target.Hurt(Damage, transform.position);
                Sfx.Play("clash", 0.6f, transform.position);
            }
            if (attackT > (Champion ? 2.1f : 1.45f)) attackT = -1;
        }
        else if (stagger <= 0 && !target.Dead && d < Reach && GameRoot.I.Fighting)
        {
            attackT = 0;
            Anim.SetTrigger(Champion ? "Heavy" : "Slash");
        }

        // advance, keeping a little apart from the others
        Vector3 want = Vector3.zero;
        if (attackT < 0 && stagger <= 0 && GameRoot.I.Fighting && !target.Dead && d > Reach * 0.8f)
        {
            float speed = d > 16 ? (Champion ? 3.6f : 4.6f) : (Champion ? 1.3f : 1.5f);
            want = to.normalized * speed;
            foreach (var o in Alive)
            {
                if (o == this) continue;
                Vector3 off = transform.position - o.transform.position; off.y = 0;
                float m = off.magnitude;
                if (m < 1.6f && m > 1e-3f) want += off / m * (1.6f - m) * 2.5f;
            }
        }
        vel = Vector3.MoveTowards(vel, want, 8 * dt);
        var p = transform.position + vel * dt;
        p.y = World.Height(p.x, p.z);
        transform.position = p;
        if (d > 0.1f) yaw = Mathf.MoveTowardsAngle(yaw, Mathf.Atan2(to.x, to.z) * Mathf.Rad2Deg, 300 * dt);
        transform.rotation = Quaternion.Euler(0, yaw, 0);
        strideSpeed = Mathf.Lerp(strideSpeed, vel.magnitude, 1 - Mathf.Exp(-8 * dt));
        Anim.SetFloat("Speed", strideSpeed);
    }

    public Vector3 Chest => chest ? chest.position : transform.position + Vector3.up * 1.3f;
}
