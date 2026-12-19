using UnityEngine;

/// <summary>
/// Gandiva in Arjuna's hand and the archer's draw. Mixamo has no bow clips for
/// this figure, so the arms are placed by the Humanoid IK on top of the clips:
/// the bow arm reaches toward the aim, the string hand comes back to the cheek.
/// </summary>
[RequireComponent(typeof(Animator))]
public class ArcherRig : MonoBehaviour
{
    public Player Player;
    Animator anim;
    Transform bow;
    LineRenderer str;
    float w;   // how far into the archer's stance
    Vector3 tipTop = new Vector3(0, 0.75f, -0.17f), tipBot = new Vector3(0, -0.75f, -0.17f);

    void Start()
    {
        anim = GetComponent<Animator>();
        bow = BuildBow().transform;
        Player.Bow = bow;
        var go = new GameObject("String");
        str = go.AddComponent<LineRenderer>();
        str.sharedMaterial = Mats.Glow;
        str.positionCount = 3;
        str.widthMultiplier = 0.008f;
        str.startColor = str.endColor = Mats.Hex(0xf3ead2);
        str.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
    }

    static GameObject BuildBow()
    {
        var kit = new MeshKit();
        Color wood = Mats.Hex(0x5a3a1e), gold = Mats.Hex(0xe6b84a), grip = Mats.Hex(0x9a1f24);
        int seg = 14;
        Vector3 prev = Vector3.zero;
        for (int i = 0; i <= seg; i++)
        {
            float t = i / (float)seg * 2 - 1;                 // -1 bottom .. 1 top
            float y = t * 0.75f;
            // bowed forward at the grip, the tips recurved back toward the archer
            float z = 0.12f * (1 - t * t) - 0.12f - Mathf.Pow(Mathf.Abs(t), 6) * 0.05f;
            var p = new Vector3(0, y, z);
            if (i > 0)
            {
                float rr = Mathf.Lerp(0.024f, 0.012f, Mathf.Abs(t));
                kit.Tube(prev, p, rr, rr, Mathf.Abs(t) < 0.12f ? grip : (Mathf.Abs(t) > 0.9f ? gold : wood), 6);
            }
            prev = p;
        }
        var go = MeshKit.Object("Gandiva", kit.Build("gandiva"), Mats.Prop);
        return go;
    }

    void OnAnimatorIK(int layer)
    {
        float target = Player.Drawing ? 1 : 0;
        w = Mathf.MoveTowards(w, target, Time.deltaTime * (target > w ? 6f : 3f));
        if (Player.Dead) w = 0;
        if (w <= 0.001f)
        {
            anim.SetIKPositionWeight(AvatarIKGoal.LeftHand, 0); anim.SetIKPositionWeight(AvatarIKGoal.RightHand, 0);
            anim.SetIKRotationWeight(AvatarIKGoal.LeftHand, 0); anim.SetIKRotationWeight(AvatarIKGoal.RightHand, 0);
            anim.SetLookAtWeight(0);
            return;
        }
        Vector3 aim = (Player.AimPoint - Shoulder()).normalized;
        Vector3 sh = Shoulder();
        Vector3 bowHand = sh + aim * 0.6f;
        Vector3 up = Vector3.ProjectOnPlane(Vector3.up, aim).normalized;
        Vector3 side = Vector3.Cross(up, aim);
        Vector3 pull = bowHand - aim * (0.2f + 0.48f * Player.DrawAmount) - side * 0.04f + up * 0.02f;
        float e = w * w * (3 - 2 * w);
        anim.SetIKPositionWeight(AvatarIKGoal.LeftHand, e);
        anim.SetIKPosition(AvatarIKGoal.LeftHand, bowHand);
        anim.SetIKRotationWeight(AvatarIKGoal.LeftHand, e * 0.8f);
        anim.SetIKRotation(AvatarIKGoal.LeftHand, Quaternion.LookRotation(aim, side) * Quaternion.Euler(0, 0, 90));
        anim.SetIKPositionWeight(AvatarIKGoal.RightHand, e);
        anim.SetIKPosition(AvatarIKGoal.RightHand, pull);
        anim.SetIKRotationWeight(AvatarIKGoal.RightHand, e * 0.5f);
        anim.SetIKRotation(AvatarIKGoal.RightHand, Quaternion.LookRotation(aim, up));
        anim.SetLookAtWeight(e, 0.25f, 0.8f, 0.3f, 0.6f);
        anim.SetLookAtPosition(Player.AimPoint);
    }

    Vector3 Shoulder()
    {
        var s = anim.GetBoneTransform(HumanBodyBones.LeftUpperArm);
        return s ? s.position : transform.position + Vector3.up * 1.45f;
    }

    void LateUpdate()
    {
        var hand = anim.GetBoneTransform(HumanBodyBones.LeftHand);
        var rhand = anim.GetBoneTransform(HumanBodyBones.RightHand);
        if (!hand) return;
        // the bow stands upright in the left fist; drawn, it faces the aim
        Vector3 aim = w > 0.01f ? (Player.AimPoint - hand.position).normalized : transform.forward;
        Vector3 restUp = Vector3.Slerp(transform.forward * 0.25f + Vector3.up, Vector3.up, w).normalized;
        Vector3 fwd = Vector3.Slerp(Vector3.Cross(transform.right, restUp), aim, w);
        bow.SetPositionAndRotation(hand.position,
            Quaternion.LookRotation(fwd, Vector3.ProjectOnPlane(restUp, fwd)));
        if (w < 0.01f)
        {
            // at rest the bow hangs from the hand, lower tip forward
            bow.rotation = Quaternion.LookRotation(transform.forward, Vector3.up) * Quaternion.Euler(-15, 0, 0);
        }
        Vector3 a = bow.TransformPoint(tipTop), b = bow.TransformPoint(tipBot);
        Vector3 nock = (a + b) * 0.5f;
        if (w > 0.01f && rhand) nock = Vector3.Lerp(nock, rhand.position, Mathf.Clamp01(w * 1.2f));
        str.SetPosition(0, a); str.SetPosition(1, nock); str.SetPosition(2, b);
        NockPoint = nock;
    }

    public static Vector3 NockPoint;
}
