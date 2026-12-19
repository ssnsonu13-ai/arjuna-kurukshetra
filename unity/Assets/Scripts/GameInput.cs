using UnityEngine;
using UnityEngine.InputSystem;

/// <summary>Keyboard and mouse, or the on-screen touch controls, read the same way.</summary>
public static class GameInput
{
    // set by the touch controls
    public static Vector2 TouchMove;
    public static Vector2 TouchLook;
    public static bool TouchDraw;
    public static bool TouchUsed;

    public static Vector2 Move
    {
        get
        {
            var k = Keyboard.current;
            Vector2 m = TouchMove;
            if (k != null)
            {
                if (k.wKey.isPressed || k.upArrowKey.isPressed) m.y += 1;
                if (k.sKey.isPressed || k.downArrowKey.isPressed) m.y -= 1;
                if (k.dKey.isPressed || k.rightArrowKey.isPressed) m.x += 1;
                if (k.aKey.isPressed || k.leftArrowKey.isPressed) m.x -= 1;
            }
            return Vector2.ClampMagnitude(m, 1);
        }
    }

    /// <summary>Degrees to turn the view this frame (x yaw, y pitch).</summary>
    public static Vector2 Look()
    {
        Vector2 d = TouchLook * 0.22f;
        TouchLook = Vector2.zero;
        var m = Mouse.current;
        if (m != null && Cursor.lockState == CursorLockMode.Locked) d += m.delta.ReadValue() * 0.12f;
        return d;
    }

    public static bool Draw
    {
        get
        {
            var m = Mouse.current;
            bool mouse = m != null && m.leftButton.isPressed && Cursor.lockState == CursorLockMode.Locked;
            var k = Keyboard.current;
            return TouchDraw || mouse || (k != null && k.fKey.isPressed);
        }
    }

    public static bool Sprint => Keyboard.current != null && Keyboard.current.leftShiftKey.isPressed;
    public static bool Pause => Keyboard.current != null && Keyboard.current.escapeKey.wasPressedThisFrame;
}
