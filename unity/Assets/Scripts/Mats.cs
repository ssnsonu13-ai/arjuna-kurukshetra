using UnityEngine;

/// <summary>The few materials everything is drawn with (made by the editor Setup, kept in Resources).</summary>
public static class Mats
{
    static Material figure, ground, prop, sky, glow;
    public static Material Figure => figure ??= Resources.Load<Material>("Materials/Figure");
    public static Material Ground => ground ??= Resources.Load<Material>("Materials/Ground");
    public static Material Prop => prop ??= Resources.Load<Material>("Materials/Prop");
    public static Material Sky => sky ??= Resources.Load<Material>("Materials/Sky");
    public static Material Glow => glow ??= Resources.Load<Material>("Materials/Glow");

    public static Color Hex(uint rgb) =>
        new Color(((rgb >> 16) & 255) / 255f, ((rgb >> 8) & 255) / 255f, (rgb & 255) / 255f).linear;
}
