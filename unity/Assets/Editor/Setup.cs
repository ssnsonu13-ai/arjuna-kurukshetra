using System.IO;
using System.Linq;
using UnityEditor;
using UnityEditor.Animations;
using UnityEngine;

// Makes the generated assets the game loads from Resources: materials and the
// two animator controllers built from the Mixamo clips.
public static class Setup
{
    const string Res = "Assets/Resources";

    static AnimationClip Clip(string name)
    {
        string p = $"Assets/Mixamo/{name}.fbx";
        var clip = AssetDatabase.LoadAllAssetsAtPath(p).OfType<AnimationClip>().FirstOrDefault(c => !c.name.StartsWith("__preview__"));
        if (clip == null) throw new System.Exception("missing clip " + p);
        return clip;
    }

    static Material Mat(string name, float shine, float rim, bool unlit = false)
    {
        string p = $"{Res}/Materials/{name}.mat";
        var m = AssetDatabase.LoadAssetAtPath<Material>(p);
        if (m == null)
        {
            m = new Material(Shader.Find("Gandiva/Lit"));
            AssetDatabase.CreateAsset(m, p);
        }
        m.shader = Shader.Find("Gandiva/Lit");
        m.SetFloat("_Shine", shine);
        m.SetFloat("_Rim", rim);
        m.SetFloat("_Unlit", unlit ? 1 : 0);
        if (unlit) m.EnableKeyword("_UNLIT"); else m.DisableKeyword("_UNLIT");
        m.enableInstancing = true;
        EditorUtility.SetDirty(m);
        return m;
    }

    static AnimatorState Add(AnimatorStateMachine sm, string n, Motion m, Vector3 at)
    {
        var s = sm.AddState(n, at); s.motion = m; return s;
    }

    static void Back(AnimatorState from, AnimatorState to, float exit = 0.85f)
    {
        var t = from.AddTransition(to); t.hasExitTime = true; t.exitTime = exit; t.duration = 0.2f;
    }

    static void Trigger(AnimatorStateMachine sm, AnimatorState to, string p, bool canSelf = false)
    {
        var t = sm.AddAnyStateTransition(to);
        t.AddCondition(AnimatorConditionMode.If, 0, p); t.duration = 0.12f; t.canTransitionToSelf = canSelf;
    }

    static AnimatorController Controller(string path)
    {
        if (File.Exists(path)) AssetDatabase.DeleteAsset(path);
        return AnimatorController.CreateAnimatorControllerAtPath(path);
    }

    static void Hero()
    {
        var ac = Controller($"{Res}/Anim/Hero.controller");
        foreach (var p in new[] { "MoveX", "MoveY" }) ac.AddParameter(p, AnimatorControllerParameterType.Float);
        foreach (var p in new[] { "Hit", "Die", "Revive" }) ac.AddParameter(p, AnimatorControllerParameterType.Trigger);
        ac.AddParameter("Kneel", AnimatorControllerParameterType.Bool);
        var layer = ac.layers[0]; layer.iKPass = true;
        ac.layers = new[] { layer };
        var sm = layer.stateMachine;
        var tree = new BlendTree { name = "Move", blendType = BlendTreeType.FreeformDirectional2D, blendParameter = "MoveX", blendParameterY = "MoveY" };
        AssetDatabase.AddObjectToAsset(tree, ac);
        tree.AddChild(Clip("standing idle 01"), Vector2.zero);
        tree.AddChild(Clip("standing walk forward"), new Vector2(0, 1.6f));
        tree.AddChild(Clip("standing walk back"), new Vector2(0, -1.6f));
        tree.AddChild(Clip("standing walk left"), new Vector2(-1.6f, 0));
        tree.AddChild(Clip("standing walk right"), new Vector2(1.6f, 0));
        tree.AddChild(Clip("Standard Run"), new Vector2(0, 5.6f));
        tree.AddChild(Clip("standing run back"), new Vector2(0, -4f));
        tree.AddChild(Clip("standing run left"), new Vector2(-4f, 0));
        tree.AddChild(Clip("standing run right"), new Vector2(4f, 0));
        var move = Add(sm, "Move", tree, new Vector3(300, 0));
        sm.defaultState = move;
        var hit = Add(sm, "Hit", Clip("Hit Reaction"), new Vector3(300, 120));
        Back(hit, move, 0.7f); Trigger(sm, hit, "Hit", true);
        var die = Add(sm, "Die", Clip("Dying"), new Vector3(560, 120));
        Trigger(sm, die, "Die");
        var rev = die.AddTransition(move); rev.AddCondition(AnimatorConditionMode.If, 0, "Revive"); rev.duration = 0.3f;
        var kneel = Add(sm, "Kneel", Clip("Kneeling Idle"), new Vector3(560, 0));
        var tk = move.AddTransition(kneel); tk.AddCondition(AnimatorConditionMode.If, 0, "Kneel"); tk.duration = 0.6f;
        var tu = kneel.AddTransition(move); tu.AddCondition(AnimatorConditionMode.IfNot, 0, "Kneel"); tu.duration = 0.6f;
        EditorUtility.SetDirty(ac);
    }

    static void Soldier()
    {
        var ac = Controller($"{Res}/Anim/Soldier.controller");
        ac.AddParameter("Speed", AnimatorControllerParameterType.Float);
        foreach (var p in new[] { "Slash", "Heavy", "Hit", "Die" }) ac.AddParameter(p, AnimatorControllerParameterType.Trigger);
        var sm = ac.layers[0].stateMachine;
        var tree = new BlendTree { name = "Move", blendType = BlendTreeType.Simple1D, blendParameter = "Speed", useAutomaticThresholds = false };
        AssetDatabase.AddObjectToAsset(tree, ac);
        tree.AddChild(Clip("Breathing Idle"), 0f);
        tree.AddChild(Clip("Sword And Shield Walk"), 1.4f);
        tree.AddChild(Clip("Standard Run"), 5.0f);
        var move = Add(sm, "Move", tree, new Vector3(300, 0));
        sm.defaultState = move;
        var slash = Add(sm, "Slash", Clip("Sword And Shield Slash"), new Vector3(300, 120));
        Back(slash, move, 0.9f); Trigger(sm, slash, "Slash");
        var heavy = Add(sm, "Heavy", Clip("Great Sword Slash"), new Vector3(300, 240));
        Back(heavy, move, 0.9f); Trigger(sm, heavy, "Heavy");
        var hit = Add(sm, "Hit", Clip("Hit Reaction"), new Vector3(560, 120));
        Back(hit, move, 0.7f); Trigger(sm, hit, "Hit", true);
        var die = Add(sm, "Die", Clip("Dying"), new Vector3(560, 240));
        Trigger(sm, die, "Die");
        EditorUtility.SetDirty(ac);
    }

    public static void Run()
    {
        Directory.CreateDirectory($"{Res}/Materials");
        Directory.CreateDirectory($"{Res}/Anim");
        AssetDatabase.Refresh();
        Mat("Figure", 0.35f, 0.3f);
        Mat("Ground", 0.02f, 0.0f);
        Mat("Prop", 0.2f, 0.12f);
        Mat("Sky", 0, 0, true);
        Mat("Glow", 0, 0, true);
        Hero();
        Soldier();
        AssetDatabase.SaveAssets();
        Debug.Log("GANDIVA_SETUP ok");
    }
}
