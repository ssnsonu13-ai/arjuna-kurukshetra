# Moving Gandiva to Unity: a plan for later

**Started.** The first chapter now runs in Unity 6000.3 LTS as a separate edition at `/unity/` (the project is
in `unity/`, the figure pipeline in `tools/unity/`; see the README). The rest of this page is the plan for the
remaining chapters.

Thaxnay's *Ramayana: The Sacred Fires* is built in **Unity 6** (6000.6.7f1, the
Universal Render Pipeline, the Input System), with characters on **Mixamo** rigs
and Mixamo animation, exported to the browser as WebGL/WebAssembly. This was read
from the files the game's page serves (see the research notes in the session).

Gandiva runs on **Three.js**, written for the browser. Its figures are now built
in **Blender** (`tools/blender/`), and loaded as glTF. This page lists what a move
to Unity would take, so it can be decided with the facts in hand.

## What has to be in place first

1. A **Unity account** and a Unity Personal licence, signed in on the machine
   that builds (Unity cannot build without an activated licence).
2. **Unity 6** installed (via Unity Hub) with the *Web* build support module.
3. A **Mixamo** login (free, Adobe account) for character animation.

## What carries over

| Gandiva today | In Unity |
|---|---|
| Blender models (`public/models/*.glb`) | Import directly (glTFast package) or re-export from Blender as FBX |
| Paintings, fonts, sounds, music | Copy into `Assets/` |
| Campaign text, verses, sources | Move to ScriptableObjects or JSON |
| Game rules (chapters, scoring, the lake choice) | Rewrite in C#; the TypeScript is the specification |
| Procedural animation (`src/art/anim.ts`) | Replace with Mixamo clips in an Animator, plus Animation Rigging for the bow arm |
| Login (Firebase), counter, GoatCounter | Firebase JS SDK from a WebGL `.jslib` bridge, or keep the web page around the game doing it, as Thaxnay's page does |
| Tests (176 rules tests, browser checks) | Unity Test Framework for rules; the browser checks keep working against the page |

## Costs to weigh

- **Download size.** Thaxnay's build is about 54 MB of data plus the engine.
  Gandiva today loads a few megabytes. Phones on slow networks will feel this.
- **Work.** Every system is rewritten: weeks, not days, and more than one session.
- **Two codebases** while the move is under way.

## Order of work, when it starts

1. Empty Unity 6 URP project; Web build of a single scene on GitHub Pages (prove the pipeline).
2. Arjuna (Blender model) on a Mixamo rig: idle, walk, run, draw, loose.
3. Bow and arrow physics; one chapter's battlefield; the chariot.
4. The remaining chapters, menus, save, login bridge.
5. Side-by-side test against the Three.js game on the same phones; switch only if it is at least as smooth.
