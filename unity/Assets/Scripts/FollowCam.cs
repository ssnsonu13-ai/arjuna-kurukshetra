using UnityEngine;

/// <summary>The over-the-shoulder view: orbits with the mouse or the right thumb, closes in while Arjuna draws.</summary>
public class FollowCam : MonoBehaviour
{
    public static FollowCam I;
    public Player Target;
    public float Yaw, Pitch = 8;
    public bool Cinematic;          // when the story holds the view
    public Vector3 CinePos, CineLook;
    Camera cam;
    float aimK;
    Vector3 pos;

    void Awake()
    {
        I = this;
        cam = GetComponent<Camera>();
    }

    public Vector3 AimRay(out Vector3 dir)
    {
        dir = transform.forward;
        return transform.position;
    }

    void LateUpdate()
    {
        float dt = Time.deltaTime;
        if (Cinematic)
        {
            pos = Vector3.Lerp(pos, CinePos, 1 - Mathf.Exp(-1.6f * dt));
            transform.position = pos;
            transform.rotation = Quaternion.Slerp(transform.rotation, Quaternion.LookRotation(CineLook - pos), 1 - Mathf.Exp(-2.5f * dt));
            cam.fieldOfView = Mathf.Lerp(cam.fieldOfView, 50, 1 - Mathf.Exp(-2 * dt));
            return;
        }
        if (!Target) return;
        Vector2 look = (Target.Controllable && !Target.Dead) ? GameInput.Look() : Vector2.zero;
        Yaw += look.x;
        Pitch = Mathf.Clamp(Pitch - look.y, -25, 40);
        aimK = Mathf.MoveTowards(aimK, Target.Drawing ? 1 : 0, dt * 4);
        float e = aimK * aimK * (3 - 2 * aimK);
        Quaternion rot = Quaternion.Euler(Pitch, Yaw, 0);
        Vector3 pivot = Target.transform.position + Vector3.up * Mathf.Lerp(1.7f, 1.62f, e);
        Vector3 off = new Vector3(Mathf.Lerp(0.45f, 0.62f, e), 0.15f, -Mathf.Lerp(4.0f, 2.1f, e));
        Vector3 want = pivot + rot * off;
        float g = World.Height(want.x, want.z) + 0.4f;
        if (want.y < g) want.y = g;
        pos = Vector3.Lerp(pos == Vector3.zero ? want : pos, want, 1 - Mathf.Exp(-14 * dt));
        transform.SetPositionAndRotation(pos, rot);
        cam.fieldOfView = Mathf.Lerp(60, 46, e);
    }

    public void SnapBehind()
    {
        if (!Target) return;
        Yaw = Target.Yaw; Pitch = 8; pos = Vector3.zero;
    }
}
