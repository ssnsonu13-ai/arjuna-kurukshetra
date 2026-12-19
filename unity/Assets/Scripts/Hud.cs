using UnityEngine;
using UnityEngine.EventSystems;
using UnityEngine.InputSystem.UI;
using UnityEngine.UI;

/// <summary>Every screen and overlay, made in code with uGUI: title, story lines, health, aim, the end, and the touch controls.</summary>
public class Hud : MonoBehaviour
{
    public static Hud I;
    public static Font Font;
    public static Sprite White, Disc, Ring;
    Canvas canvas;
    RectTransform root;
    GameObject title, play, end, touch, speech, lockHint;
    Text waveText, foesText, speakerText, lineText, refText, endTitle, endBody, endButtonText;
    Image healthFill, drawRing, hitMark, flash, crossDot;
    float hitT, flashT, speechT;
    public System.Action OnBegin, OnAgain;

    public static bool TouchMode;

    void Awake()
    {
        I = this;
        Font = Resources.GetBuiltinResource<Font>("LegacyRuntime.ttf");
        White = Sprite.Create(Tex(4, (x, y) => 1), new Rect(0, 0, 4, 4), Vector2.one * 0.5f);
        Disc = Sprite.Create(Tex(64, (x, y) => Mathf.Clamp01((31.5f - Mathf.Sqrt(x * x + y * y)) * 1.2f)), new Rect(0, 0, 64, 64), Vector2.one * 0.5f);
        Ring = Sprite.Create(Tex(64, (x, y) => { float r = Mathf.Sqrt(x * x + y * y); return Mathf.Clamp01((31.5f - r) * 1.2f) * Mathf.Clamp01((r - 26f) * 1.2f); }), new Rect(0, 0, 64, 64), Vector2.one * 0.5f);

        canvas = gameObject.AddComponent<Canvas>();
        canvas.renderMode = RenderMode.ScreenSpaceOverlay;
        var cs = gameObject.AddComponent<CanvasScaler>();
        cs.uiScaleMode = CanvasScaler.ScaleMode.ScaleWithScreenSize;
        cs.referenceResolution = new Vector2(1280, 720);
        cs.matchWidthOrHeight = 0.6f;
        gameObject.AddComponent<GraphicRaycaster>();
        root = (RectTransform)transform;
        var es = new GameObject("EventSystem");
        es.AddComponent<EventSystem>();
        es.AddComponent<InputSystemUIInputModule>();

        TouchMode = Application.isMobilePlatform || UnityEngine.InputSystem.Touchscreen.current != null && UnityEngine.InputSystem.Mouse.current == null;
        BuildPlay(); BuildSpeech(); BuildTouch(); BuildTitle(); BuildEnd();
        flash = Img(root, "Flash", new Color(0.6f, 0.05f, 0.03f, 0), Vector2.zero, Vector2.one, Vector2.zero, Vector2.zero);
        flash.raycastTarget = false;
        ShowTitle();
    }

    static Texture2D Tex(int n, System.Func<float, float, float> a)
    {
        var t = new Texture2D(n, n, TextureFormat.RGBA32, false) { wrapMode = TextureWrapMode.Clamp };
        var px = new Color32[n * n];
        for (int y = 0; y < n; y++)
            for (int x = 0; x < n; x++)
                px[y * n + x] = new Color(1, 1, 1, a(x - (n - 1) / 2f, y - (n - 1) / 2f));
        t.SetPixels32(px); t.Apply();
        return t;
    }

    // ---- small builders
    public static RectTransform Rect(Transform parent, string name, Vector2 aMin, Vector2 aMax, Vector2 pos, Vector2 size)
    {
        var go = new GameObject(name, typeof(RectTransform));
        var r = (RectTransform)go.transform;
        r.SetParent(parent, false);
        r.anchorMin = aMin; r.anchorMax = aMax; r.anchoredPosition = pos; r.sizeDelta = size;
        return r;
    }
    public static Image Img(Transform parent, string name, Color c, Vector2 aMin, Vector2 aMax, Vector2 pos, Vector2 size, Sprite s = null)
    {
        var r = Rect(parent, name, aMin, aMax, pos, size);
        var i = r.gameObject.AddComponent<Image>(); i.sprite = s ?? White; i.color = c;
        return i;
    }
    public static Text Txt(Transform parent, string name, string s, int size, Color c, TextAnchor a, Vector2 aMin, Vector2 aMax, Vector2 pos, Vector2 dim, FontStyle st = FontStyle.Normal)
    {
        var r = Rect(parent, name, aMin, aMax, pos, dim);
        var t = r.gameObject.AddComponent<Text>();
        t.font = Font; t.text = s; t.fontSize = size; t.color = c; t.alignment = a; t.fontStyle = st;
        t.horizontalOverflow = HorizontalWrapMode.Wrap; t.verticalOverflow = VerticalWrapMode.Overflow;
        t.raycastTarget = false;
        var sh = r.gameObject.AddComponent<Shadow>(); sh.effectColor = new Color(0, 0, 0, 0.6f); sh.effectDistance = new Vector2(1.5f, -1.5f);
        return t;
    }
    Button Btn(Transform parent, string label, Vector2 pos, Vector2 size, System.Action click, out Text text)
    {
        var img = Img(parent, label, new Color(0.9f, 0.62f, 0.2f, 0.95f), new Vector2(0.5f, 0.5f), new Vector2(0.5f, 0.5f), pos, size);
        var b = img.gameObject.AddComponent<Button>();
        var cb = b.colors; cb.highlightedColor = new Color(1, 0.85f, 0.6f); cb.pressedColor = new Color(0.8f, 0.5f, 0.2f); b.colors = cb;
        b.onClick.AddListener(() => click());
        text = Txt(img.transform, "Label", label, 30, new Color(0.16f, 0.08f, 0.03f), TextAnchor.MiddleCenter, Vector2.zero, Vector2.one, Vector2.zero, Vector2.zero, FontStyle.Bold);
        return b;
    }

    static readonly Color Gold = new Color(1f, 0.84f, 0.5f), Cream = new Color(1f, 0.96f, 0.88f);

    void BuildTitle()
    {
        var bg = Img(root, "Title", new Color(0.08f, 0.04f, 0.02f, 0.55f), Vector2.zero, Vector2.one, Vector2.zero, Vector2.zero);
        title = bg.gameObject;
        Txt(bg.transform, "Name", "GANDIVA", 110, Gold, TextAnchor.MiddleCenter, new Vector2(0, 0.5f), new Vector2(1, 0.5f), new Vector2(0, 170), new Vector2(0, 140), FontStyle.Bold);
        Txt(bg.transform, "Sub", "Arjuna at Kurukshetra  ·  the Unity edition", 30, Cream, TextAnchor.MiddleCenter, new Vector2(0, 0.5f), new Vector2(1, 0.5f), new Vector2(0, 85), new Vector2(0, 50));
        Txt(bg.transform, "Story", "The first day. The Kaurava host advances across the field of dharma. Krishna holds the reins; Gandiva is in your hand.",
            24, Cream, TextAnchor.MiddleCenter, new Vector2(0.5f, 0.5f), new Vector2(0.5f, 0.5f), new Vector2(0, 10), new Vector2(820, 90));
        Btn(bg.transform, "Take up Gandiva", new Vector2(0, -90), new Vector2(380, 76), () => OnBegin?.Invoke(), out _);
        string controls = TouchMode
            ? "Left thumb: move.  Right thumb: look.  Hold the bow button to draw, let go to loose."
            : "WASD: move  ·  Mouse: look  ·  Hold the left button to draw Gandiva, let go to loose  ·  Shift: run  ·  Esc: free the mouse";
        Txt(bg.transform, "Controls", controls, 20, new Color(1, 0.92f, 0.8f, 0.9f), TextAnchor.MiddleCenter, new Vector2(0.5f, 0.5f), new Vector2(0.5f, 0.5f), new Vector2(0, -180), new Vector2(1000, 60));
        Txt(bg.transform, "Credit", "Made by ssnsonu13-ai with Claude  ·  Unity 6, Blender, Mixamo", 18, new Color(1, 0.92f, 0.8f, 0.75f), TextAnchor.LowerCenter, new Vector2(0, 0), new Vector2(1, 0), new Vector2(0, 26), new Vector2(0, 30));
    }

    void BuildEnd()
    {
        var bg = Img(root, "End", new Color(0.08f, 0.04f, 0.02f, 0.65f), Vector2.zero, Vector2.one, Vector2.zero, Vector2.zero);
        end = bg.gameObject;
        endTitle = Txt(bg.transform, "Title", "", 72, Gold, TextAnchor.MiddleCenter, new Vector2(0, 0.5f), new Vector2(1, 0.5f), new Vector2(0, 150), new Vector2(0, 100), FontStyle.Bold);
        endBody = Txt(bg.transform, "Body", "", 26, Cream, TextAnchor.MiddleCenter, new Vector2(0.5f, 0.5f), new Vector2(0.5f, 0.5f), new Vector2(0, 20), new Vector2(900, 160));
        Btn(bg.transform, "Fight again", new Vector2(0, -130), new Vector2(340, 72), () => OnAgain?.Invoke(), out endButtonText);
        end.SetActive(false);
    }

    void BuildPlay()
    {
        var p = Rect(root, "Play", Vector2.zero, Vector2.one, Vector2.zero, Vector2.zero);
        play = p.gameObject;
        Img(p, "HealthBack", new Color(0, 0, 0, 0.45f), new Vector2(0, 1), new Vector2(0, 1), new Vector2(170, -36), new Vector2(300, 18));
        healthFill = Img(p, "Health", new Color(0.86f, 0.3f, 0.18f), new Vector2(0, 1), new Vector2(0, 1), new Vector2(170, -36), new Vector2(294, 12));
        healthFill.type = Image.Type.Filled; healthFill.fillMethod = Image.FillMethod.Horizontal;
        Txt(p, "HealthName", "ARJUNA", 18, Gold, TextAnchor.MiddleLeft, new Vector2(0, 1), new Vector2(0, 1), new Vector2(170, -60), new Vector2(300, 24), FontStyle.Bold);
        waveText = Txt(p, "Wave", "", 26, Gold, TextAnchor.MiddleCenter, new Vector2(0.5f, 1), new Vector2(0.5f, 1), new Vector2(0, -34), new Vector2(700, 36), FontStyle.Bold);
        foesText = Txt(p, "Foes", "", 20, Cream, TextAnchor.MiddleCenter, new Vector2(0.5f, 1), new Vector2(0.5f, 1), new Vector2(0, -64), new Vector2(500, 28));
        crossDot = Img(p, "Cross", new Color(1, 0.95f, 0.85f, 0.9f), new Vector2(0.5f, 0.5f), new Vector2(0.5f, 0.5f), Vector2.zero, new Vector2(6, 6), Disc);
        drawRing = Img(p, "Draw", new Color(1, 0.8f, 0.35f, 0.95f), new Vector2(0.5f, 0.5f), new Vector2(0.5f, 0.5f), Vector2.zero, new Vector2(46, 46), Ring);
        drawRing.type = Image.Type.Filled; drawRing.fillMethod = Image.FillMethod.Radial360; drawRing.fillOrigin = 2; drawRing.fillAmount = 0;
        hitMark = Img(p, "Hit", new Color(1, 1, 1, 0), new Vector2(0.5f, 0.5f), new Vector2(0.5f, 0.5f), Vector2.zero, new Vector2(30, 30), Ring);
        foreach (var g in new Graphic[] { healthFill, crossDot, drawRing, hitMark }) g.raycastTarget = false;
        lockHint = Txt(p, "Lock", "Click to take aim", 26, Cream, TextAnchor.MiddleCenter, new Vector2(0.5f, 0.5f), new Vector2(0.5f, 0.5f), new Vector2(0, -80), new Vector2(600, 40)).gameObject;
        play.SetActive(false);
    }

    void BuildSpeech()
    {
        var bg = Img(root, "Speech", new Color(0.1f, 0.05f, 0.02f, 0.72f), new Vector2(0.5f, 0), new Vector2(0.5f, 0), new Vector2(0, 150), new Vector2(940, 150));
        bg.raycastTarget = false;
        speech = bg.gameObject;
        speakerText = Txt(bg.transform, "Who", "", 22, Gold, TextAnchor.UpperLeft, Vector2.zero, Vector2.one, new Vector2(0, -12), new Vector2(-48, -24), FontStyle.Bold);
        lineText = Txt(bg.transform, "Line", "", 24, Cream, TextAnchor.UpperLeft, Vector2.zero, Vector2.one, new Vector2(0, -44), new Vector2(-48, -60));
        refText = Txt(bg.transform, "Ref", "", 17, new Color(1, 0.86f, 0.62f, 0.8f), TextAnchor.LowerRight, Vector2.zero, Vector2.one, new Vector2(0, 10), new Vector2(-48, -20), FontStyle.Italic);
        speech.SetActive(false);
    }

    void BuildTouch()
    {
        var p = Rect(root, "Touch", Vector2.zero, Vector2.one, Vector2.zero, Vector2.zero);
        touch = p.gameObject;
        var lookPad = Img(p, "LookPad", new Color(1, 1, 1, 0), new Vector2(0.45f, 0), new Vector2(1, 1), Vector2.zero, Vector2.zero);
        lookPad.gameObject.AddComponent<TouchLook>();
        var stickBase = Img(p, "Stick", new Color(1, 1, 1, 0.16f), new Vector2(0, 0), new Vector2(0, 0), new Vector2(170, 170), new Vector2(220, 220), Disc);
        var knob = Img(stickBase.transform, "Knob", new Color(1, 0.9f, 0.7f, 0.5f), new Vector2(0.5f, 0.5f), new Vector2(0.5f, 0.5f), Vector2.zero, new Vector2(90, 90), Disc);
        knob.raycastTarget = false;
        stickBase.gameObject.AddComponent<TouchStick>().Knob = knob.rectTransform;
        var fire = Img(p, "Draw", new Color(0.95f, 0.62f, 0.2f, 0.6f), new Vector2(1, 0), new Vector2(1, 0), new Vector2(-150, 170), new Vector2(170, 170), Disc);
        fire.gameObject.AddComponent<TouchButton>();
        Txt(fire.transform, "L", "DRAW", 28, new Color(0.2f, 0.1f, 0.03f), TextAnchor.MiddleCenter, Vector2.zero, Vector2.one, Vector2.zero, Vector2.zero, FontStyle.Bold);
        touch.SetActive(false);
    }

    // ---- what the game calls
    public void ShowTitle() { title.SetActive(true); play.SetActive(false); end.SetActive(false); touch.SetActive(false); speech.SetActive(false); }
    public void ShowPlay() { title.SetActive(false); end.SetActive(false); play.SetActive(true); touch.SetActive(TouchMode); }
    public void ShowEnd(bool won, string body)
    {
        play.SetActive(false); touch.SetActive(false); speech.SetActive(false);
        end.SetActive(true);
        endTitle.text = won ? "VICTORY" : "ARJUNA FALLS";
        endBody.text = body;
        endButtonText.text = won ? "Fight again" : "Rise and fight again";
    }
    public void Say(string who, string line, string reference, float secs)
    {
        speech.SetActive(true);
        speakerText.text = who; lineText.text = line; refText.text = reference;
        speechT = secs;
    }
    public void Wave(string s, string foes) { waveText.text = s; foesText.text = foes; }
    public void HitMark(bool kill) { hitT = kill ? 0.5f : 0.25f; hitMark.color = kill ? new Color(1, 0.45f, 0.3f, 1) : new Color(1, 1, 1, 1); }
    public void Flash() { flashT = 0.35f; }

    void Update()
    {
        float dt = Time.unscaledDeltaTime;
        var p = GameRoot.I ? GameRoot.I.Hero : null;
        if (p)
        {
            healthFill.fillAmount = p.Health / Player.MaxHealth;
            drawRing.fillAmount = p.DrawAmount;
            crossDot.color = new Color(1, 0.95f, 0.85f, p.Drawing ? 1 : 0.55f);
        }
        hitT -= dt;
        var hc = hitMark.color; hc.a = Mathf.Clamp01(hitT * 4); hitMark.color = hc;
        hitMark.rectTransform.sizeDelta = Vector2.one * (30 + (0.5f - Mathf.Max(0, hitT)) * 30);
        flashT -= dt;
        flash.color = new Color(0.6f, 0.05f, 0.03f, Mathf.Clamp01(flashT) * 0.6f);
        if (speechT > 0) { speechT -= dt; if (speechT <= 0) speech.SetActive(false); }
        if (lockHint) lockHint.SetActive(play.activeSelf && !TouchMode && Cursor.lockState != CursorLockMode.Locked && GameRoot.I && GameRoot.I.Fighting);
    }
}
