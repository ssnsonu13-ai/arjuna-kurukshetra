using UnityEngine;

/// <summary>Keeps the sky dome centred on the camera.</summary>
public class FollowCameraXZ : MonoBehaviour
{
    void LateUpdate()
    {
        var c = Camera.main;
        if (c) transform.position = new Vector3(c.transform.position.x, 0, c.transform.position.z);
    }
}
