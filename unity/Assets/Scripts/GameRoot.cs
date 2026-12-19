using System.Collections;
using UnityEngine;
using UnityEngine.InputSystem;

/// <summary>
/// The chapter: the first day at Kurukshetra. Krishna rouses Arjuna (Gita 2.3),
/// three waves of the Kaurava van come on, Krishna speaks between them (2.38,
/// 2.47), and the last brings a champion. Win, or fall and rise again.
/// </summary>
public class GameRoot : MonoBehaviour
{
    public static GameRoot I;
    public Player Hero;
    public bool Fighting;
    Animator krishna;
    GameObject chariot;
    Hud hud;
    FollowCam cam;
    Arrows arrows;
    int wave, toSpawn, fallen, waveSize;
    bool champion;
    float spawnT, titleT;
    enum Phase { Title, Story, Wave, Between, End }
    Phase phase = Phase.Title;

    // Gita verses, in the plain renderings written for the main game (src/campaign/verses.ts)
    const string V2_3 = "Do not yield to this weakness, Partha; it does not become you. Cast off this petty faint-heartedness and arise, scorcher of foes.";
    const string V2_38 = "Holding pleasure and pain, gain and loss, victory and defeat alike, gird yourself for battle; so you will incur no sin.";
    const string V2_47 = "Your right is to action alone, never to its fruits. Do not let the fruit of action be your motive, nor be attached to inaction.";
    const string V2_48 = "Steadfast in yoga, perform your actions, Dhananjaya, abandoning attachment and even-minded in success and failure; evenness of mind is called yoga.";

    void Awake() { I = this; }

    void Start()
    {
        Application.targetFrameRate = 60;
        QualitySettings.vSyncCount = 0;
        Sfx.Init(transform);
        World.Build();

        chariot = World.Chariot(World.OnGround(-4.5f, -2f), 180);
        var kp = chariot.transform.TransformPoint(new Vector3(0, 1.19f, -0.45f));
        krishna = Figure("Krishna", "Soldier", kp, 0).GetComponent<Animator>();

        var heroGo = Figure("Arjuna", "Hero", World.OnGround(0, 2), 0);
        Hero = heroGo.AddComponent<Player>();
        Hero.Anim = heroGo.GetComponent<Animator>();
        heroGo.AddComponent<ArcherRig>().Player = Hero;
        Hero.Place(World.OnGround(0, 2), 0);
        Hero.OnShot = Shoot;
        Soldier.SetTarget(Hero);

        var camGo = new GameObject("Camera", typeof(Camera), typeof(AudioListener)) { tag = "MainCamera" };
        var c = camGo.GetComponent<Camera>();
        c.nearClipPlane = 0.1f; c.farClipPlane = 1400;
        c.clearFlags = CameraClearFlags.SolidColor; c.backgroundColor = Mats.Hex(0xe2c193);
        cam = camGo.AddComponent<FollowCam>();
        cam.Target = Hero;
        cam.Cinematic = true;
        arrows = new GameObject("Arrows").AddComponent<Arrows>();

        hud = new GameObject("Hud", typeof(RectTransform)).AddComponent<Hud>();
        hud.OnBegin = Begin;
        hud.OnAgain = Again;
        Debug.Log("GANDIVA_BOOT ok");
    }

    static GameObject Figure(string model, string controller, Vector3 at, float yaw)
    {
        var go = Instantiate(Resources.Load<GameObject>("Models/" + model), at, Quaternion.Euler(0, yaw, 0));
        go.name = model;
        foreach (var r in go.GetComponentsInChildren<SkinnedMeshRenderer>())
        {
            r.sharedMaterial = Mats.Figure;
            r.updateWhenOffscreen = false;
        }
        var an = go.GetComponent<Animator>();
        an.runtimeAnimatorController = Resources.Load<RuntimeAnimatorController>("Anim/" + controller);
        an.cullingMode = AnimatorCullingMode.CullUpdateTransforms;
        return go;
    }

    // ---- the flow of the chapter
    void Begin()
    {
        Sfx.StartAmbience();
        StartCoroutine(Opening());
    }

    IEnumerator Opening()
    {
        phase = Phase.Story;
        hud.ShowPlay();
        Sfx.Play("conch", 0.9f);
        cam.Cinematic = true;
        cam.CinePos = krishna.transform.position + new Vector3(6.7f, 1.3f, 1.35f);
        cam.CineLook = krishna.transform.position + Vector3.up * 1.2f;
        yield return new WaitForSeconds(1.2f);
        hud.Say("Krishna", V2_3, "Bhagavad Gita 2.3", 7.5f);
        yield return new WaitForSeconds(7f);
        cam.CinePos = Hero.transform.position + new Vector3(1.2f, 2.2f, -4.6f);
        cam.CineLook = Hero.transform.position + new Vector3(0, 1.4f, 30);
        hud.Say("Sanjaya", "The Kaurava van comes on across the plain, with standards and shields. Arjuna takes up Gandiva.", "", 4.5f);
        yield return new WaitForSeconds(3.2f);
        cam.Cinematic = false;
        cam.SnapBehind();
        Hero.Controllable = true;
        StartWave(1);
    }

    void StartWave(int n)
    {
        wave = n; fallen = 0;
        waveSize = n == 1 ? 6 : n == 2 ? 9 : 11;
        champion = n == 3;
        toSpawn = waveSize;
        spawnT = 0.5f;
        Fighting = true;
        phase = Phase.Wave;
        UpdateWaveText();
    }

    void UpdateWaveText()
    {
        hud.Wave($"WAVE {wave} OF 3", $"Foes remaining: {waveSize - fallen}");
    }

    public void SoldierFell(Soldier s)
    {
        fallen++;
        UpdateWaveText();
        if (fallen >= waveSize) StartCoroutine(WaveDone());
    }

    IEnumerator WaveDone()
    {
        Fighting = false;
        phase = Phase.Between;
        yield return new WaitForSeconds(2.2f);
        if (wave == 1)
        {
            hud.Say("Krishna", V2_38, "Bhagavad Gita 2.38", 8f);
            yield return new WaitForSeconds(8.5f);
            StartWave(2);
        }
        else if (wave == 2)
        {
            hud.Say("Krishna", V2_47, "Bhagavad Gita 2.47", 8f);
            yield return new WaitForSeconds(5f);
            hud.Say("Sanjaya", "A Kaurava champion in gold mail leads the last rush, with a great sword.", "", 4f);
            yield return new WaitForSeconds(4.2f);
            StartWave(3);
        }
        else
        {
            phase = Phase.End;
            Hero.Controllable = false;
            Sfx.Play("conch", 0.9f);
            yield return new WaitForSeconds(1.2f);
            Cursor.lockState = CursorLockMode.None;
            hud.ShowEnd(true, $"The Kaurava van is broken for this day.\n\n“{V2_48}”\nBhagavad Gita 2.48");
        }
    }

    void Again()
    {
        StopAllCoroutines();
        foreach (var s in Soldier.Alive.ToArray()) Destroy(s.gameObject);
        foreach (var s in FindObjectsByType<Soldier>(FindObjectsSortMode.None)) Destroy(s.gameObject);
        arrows.Clear();
        Hero.Revive();
        Hero.Place(World.OnGround(0, 2), 0);
        cam.SnapBehind();
        hud.ShowPlay();
        Hero.Controllable = true;
        // a fall replays the wave; a victory starts the day again
        StartWave(phase == Phase.End && Hero.Health > 0 && wave == 3 && fallen >= waveSize ? 1 : Mathf.Max(1, wave));
    }

    void Spawn(bool champ)
    {
        float x = Random.Range(-26f, 26f) + Hero.transform.position.x * 0.5f;
        float z = Hero.transform.position.z + Random.Range(48f, 64f);
        var go = Figure("Soldier", "Soldier", World.OnGround(x, z), 180);
        var s = go.AddComponent<Soldier>();
        s.Anim = go.GetComponent<Animator>();
        s.Init(champ);
        if (champ) foreach (var r in go.GetComponentsInChildren<SkinnedMeshRenderer>())
        {
            var b = new MaterialPropertyBlock(); b.SetColor("_Tint", new Color(1.5f, 1.25f, 0.7f)); r.SetPropertyBlock(b);
        }
    }

    // ---- each frame
    void Update()
    {
        float dt = Time.deltaTime;
        if (phase == Phase.Title)
        {
            titleT += dt;
            var c = Hero.transform.position;
            cam.CinePos = c + new Vector3(Mathf.Sin(titleT * 0.06f) * 6.5f, 2.4f, Mathf.Cos(titleT * 0.06f) * 6.5f + 1);
            cam.CineLook = c + Vector3.up * 1.3f + new Vector3(-2, 0, -1);
        }

        if (phase == Phase.Wave && Fighting)
        {
            spawnT -= dt;
            int cap = 8;
            if (toSpawn > 0 && spawnT <= 0 && Soldier.Alive.Count < cap)
            {
                bool champ = champion && toSpawn == waveSize - 4;
                Spawn(champ);
                toSpawn--;
                spawnT = 0.9f;
            }
            if (Hero.Dead) StartCoroutine(Fell());
        }

        if (Hero.Controllable && !Hud.TouchMode && Mouse.current != null && Mouse.current.leftButton.wasPressedThisFrame && Cursor.lockState != CursorLockMode.Locked)
            Cursor.lockState = CursorLockMode.Locked;

        Aim();
    }

    IEnumerator Fell()
    {
        Fighting = false;
        phase = Phase.End;
        Hero.Controllable = false;
        yield return new WaitForSeconds(2.5f);
        Cursor.lockState = CursorLockMode.None;
        hud.ShowEnd(false, $"Wave {wave} overcame you.\n\n“{V2_3}”\nBhagavad Gita 2.3");
    }

    void Aim()
    {
        var t = cam.transform;
        Vector3 o = t.position, d = t.forward;
        Vector3 point = o + d * 120;
        // what the crosshair rests on: a soldier, else the ground
        float best = float.MaxValue;
        foreach (var s in Soldier.Alive)
        {
            Vector3 c = s.Chest;
            float along = Vector3.Dot(c - o, d);
            if (along < 2) continue;
            float off = Vector3.Distance(o + d * along, c);
            float tol = Hud.TouchMode ? Mathf.Max(0.6f, along * 0.12f) : 0.45f;    // a generous aim assist for thumbs
            if (off < tol && along < best) { best = along; point = c; }
        }
        if (best == float.MaxValue)
        {
            for (float s = 2; s < 160; s += 1.5f)
            {
                Vector3 p = o + d * s;
                if (p.y < World.Height(p.x, p.z)) { point = p; break; }
            }
        }
        Hero.AimPoint = point;
    }

    void Shoot(float draw)
    {
        Vector3 from = ArcherRig.NockPoint;
        if (from == Vector3.zero) from = Hero.transform.position + Vector3.up * 1.5f;
        Vector3 to = Hero.AimPoint;
        float v = Mathf.Lerp(30f, 72f, draw), g = 9.81f * 0.55f;
        Vector3 flat = to - from; float h = flat.y; flat.y = 0;
        float x = flat.magnitude;
        Vector3 dir = (to - from).normalized;
        // lift the shot so it falls onto the mark (the lower of the two arcs)
        float v2 = v * v, disc = v2 * v2 - g * (g * x * x + 2 * h * v2);
        if (disc > 0 && x > 0.5f)
        {
            float ang = Mathf.Atan((v2 - Mathf.Sqrt(disc)) / (g * x));
            dir = (flat.normalized * Mathf.Cos(ang) + Vector3.up * Mathf.Sin(ang)).normalized;
        }
        arrows.Loose(from, dir, draw);
    }
}
