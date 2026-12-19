using UnityEngine;

/// <summary>Arjuna on foot: moves relative to the view, draws and looses Gandiva, takes wounds.</summary>
public class Player : MonoBehaviour
{
    public Animator Anim;
    public float Health = 100;
    public const float MaxHealth = 100;
    public float DrawAmount;          // 0..1
    public bool Drawing;
    public Vector3 AimPoint;
    public bool Dead;
    public bool Controllable;
    public Transform Bow;             // set by ArcherRig
    public System.Action<float> OnShot;

    Vector3 vel;
    float yaw, sinceHurt = 99, cooldown;
    Vector2 animMove;
    public float Yaw => yaw;

    public void Place(Vector3 p, float y) { transform.position = p; yaw = y; transform.rotation = Quaternion.Euler(0, y, 0); vel = Vector3.zero; }

    public void Revive()
    {
        Health = MaxHealth; Dead = false; DrawAmount = 0; Drawing = false;
        Anim.ResetTrigger("Die"); Anim.SetTrigger("Revive");
    }

    public void Hurt(float dmg, Vector3 from)
    {
        if (Dead) return;
        Health -= dmg; sinceHurt = 0;
        Sfx.Play("hurt", 0.8f);
        Hud.I?.Flash();
        if (Health <= 0) { Health = 0; Dead = true; Drawing = false; DrawAmount = 0; Anim.SetTrigger("Die"); }
        else if (!Drawing) Anim.SetTrigger("Hit");
    }

    void Update()
    {
        float dt = Time.deltaTime;
        var cam = FollowCam.I;
        Vector2 inp = (Controllable && !Dead) ? GameInput.Move : Vector2.zero;
        bool wantDraw = Controllable && !Dead && GameInput.Draw;

        // draw and loose
        cooldown -= dt;
        if (wantDraw && cooldown <= 0)
        {
            if (!Drawing) { Drawing = true; Sfx.Play("draw", 0.35f); }
            DrawAmount = Mathf.Min(1, DrawAmount + dt / 0.6f);
        }
        else if (Drawing)
        {
            Drawing = false;
            if (DrawAmount > 0.2f) { OnShot?.Invoke(DrawAmount); cooldown = 0.22f; }
            DrawAmount = 0;
        }
        bool aiming = Drawing;

        // move
        float camYaw = cam ? cam.Yaw : yaw;
        Vector3 fwd = Quaternion.Euler(0, camYaw, 0) * Vector3.forward, right = Quaternion.Euler(0, camYaw, 0) * Vector3.right;
        Vector3 want = (fwd * inp.y + right * inp.x);
        float speed = aiming ? 1.6f : (GameInput.Sprint || inp.magnitude > 0.95f ? 5.6f : 3.4f);
        if (!aiming && inp.magnitude < 0.95f && !GameInput.Sprint) speed = Mathf.Lerp(1.4f, 5.6f, inp.magnitude);
        vel = Vector3.MoveTowards(vel, want * speed, (want.sqrMagnitude > 0.01f ? 14f : 18f) * dt);
        var p = transform.position + vel * dt;
        float r = new Vector2(p.x, p.z).magnitude;
        if (r > 85) { var n = new Vector3(p.x, 0, p.z).normalized; p -= n * (r - 85); }   // keep to the field
        p.y = World.Height(p.x, p.z);
        transform.position = p;

        // face where he aims, or where he runs
        float targetYaw = yaw;
        if (aiming) targetYaw = camYaw;
        else if (vel.sqrMagnitude > 0.2f) targetYaw = Mathf.Atan2(vel.x, vel.z) * Mathf.Rad2Deg;
        if (!Dead) yaw = Mathf.MoveTowardsAngle(yaw, targetYaw, (aiming ? 720 : 540) * dt);
        transform.rotation = Quaternion.Euler(0, yaw, 0);

        // animation: velocity in his own frame
        Vector3 local = Quaternion.Euler(0, -yaw, 0) * vel;
        animMove = Vector2.Lerp(animMove, new Vector2(local.x, local.z), 1 - Mathf.Exp(-10 * dt));
        Anim.SetFloat("MoveX", animMove.x);
        Anim.SetFloat("MoveY", animMove.y);

        // breath returns when the fighting pauses
        sinceHurt += dt;
        if (!Dead && sinceHurt > 4) Health = Mathf.Min(MaxHealth, Health + 4 * dt);
    }
}
