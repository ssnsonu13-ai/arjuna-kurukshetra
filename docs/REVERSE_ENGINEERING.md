# Reverse-engineering notes: the reference game

**Subject.** *Thaxnay's Ramayana: The Sacred Fires*, a browser game at `thaxnay.com/ramayana/`.

**Purpose.** To work out what *kind* of game it is (genre, controls, structure, how it is
delivered on the web) so that an original game of the same type could be designed around
Arjuna at Kurukshetra.

**What this is not.** A port, a clone or an asset rip. No code, art, audio, text, level
layout, name or visual identity from the reference is in this repository. See
[What was deliberately not taken](#what-was-deliberately-not-taken).

---

## Method, and an honest note about REA

The brief asked for the teardown to be done with **REA**, the `rea-video`
reverse-engineering skill. REA is a *video* teardown tool: it takes a video file, cuts it
into shots, classifies how each shot was made, pulls out overlays and audio, and writes a
remake plan. It could not be run on this job, for three independent reasons:

1. The subject is a live, interactive Unity build, not a video. There was no footage to
   give the tool.
2. Footage could not be made. The build environment's network policy refused the host
   (the proxy answered `403` for `thaxnay.com`), so the game could not be loaded and
   played in a browser there, and so could not be recorded.
3. The `rea-video` command-line tool was not installed in that environment.

So REA's *method* was applied by hand to the evidence that could be had: every claim
below is tied to something observed, and what could not be observed is listed as unknown
rather than guessed. **REA's video pipeline itself was not run, and nothing in this
document should be read as its output.**

The evidence is one static scrape of the page: its rendered text and its raw HTML
(about 72 kB), fetched once through a scraping service, with the tracking parameters
stripped from the link first. The game binary itself (`Build/*.wasm.br`, `*.data.br`)
was never downloaded, decompiled or inspected.

Each finding is marked:

- **Observed**: literally present in the page text or page source.
- **Inferred**: follows from observed facts, but was not seen directly.
- **Unknown**: could not be determined from the evidence.

---

## Findings

### 1. What kind of game it is

| Finding | Evidence | Confidence |
|---|---|---|
| Third-person action game with a bow as the main weapon | The control list: move, look, "Draw, then loose: hold left click", "Aim: right click", run, jump, roll, "Strike with the bow", "Act when it is offered" | Observed |
| The hero is Rama; the setting is the forest of Dandaka | Page text: "Play as Rama in the forest of Dandaka." | Observed |
| The bow is held to draw and released to loose | "Draw, then loose: Hold `Left click`" | Observed |
| A longer hold gives a stronger shot | Usual for the genre; not stated on the page | Inferred |
| Special arrows are bought with a resource called SP | "Rope arrow (15 SP)", "Fire arrow (30 SP)", "Wind arrow (20 SP)", each with a description | Observed |
| The special arrows are also traversal tools | The rope arrow "pulls Rama there through the air: across a gap, or up to a ledge"; the wind arrow "throws Rama high into the air, where time slows" | Observed |
| There is a second mode: flying on the back of Jatayu | A second key list (turn, press on, dive, "beat his wings", "burst of speed", "Jatayu's assault") and a scene named `Flight` | Observed |
| A hub with areas reached from it | Scene names `Hub`, `DarkForest`, `Crag`, `Flight`; buttons "Back to the forest home" and "Return to the nearest found shrine" | Observed |
| Shrines restore the player | "Pillars of blue light stand over shrines. Praying at one restores the sages' blessing and your spirit." | Observed |
| The player is guided by an objective line and by markers | "What to do next is written on your screen beside a small gold diamond. Gold markers show the way." A button hides and shows the markers. | Observed |
| Techniques are taught in a practice space | "Lessons ... Practise in the forest home." | Observed |
| The goal is to relight fires | The subtitle "The Sacred Fires"; "Every fire burns again, and Jatayu flies"; a public count of "diyas lit" by players who have finished | Observed |

### 2. Controls

**On foot** (Observed, from the page's own key list):

| Action | Reference binding |
|---|---|
| Move | `W` `A` `S` `D` |
| Look | Mouse |
| Draw, then loose | Hold left click |
| Aim | Right click |
| Run | `Shift` |
| Jump | `Space` |
| Roll | `E` |
| Strike with the bow | `Q` |
| Act when it is offered | `F` |
| Pause | `Esc`, `P` |

**In flight**: turn `A` `D`, press on `W`, dive `S`, beat wings `Space`, burst of speed `E`,
draw and loose with the left button, aim with the right, a special attack on `Q`.

**Touch** (Observed, from the page's touch instructions): the left thumb on a ring moves;
dragging anywhere else looks; holding a bow button draws, sliding aims, letting go
looses; roll, jump and strike buttons sit beside the bow; a separate button, held and
slid, chooses the special arrow.

### 3. Screens and flow

Observed in the page source as states of one overlay element: `loading`, `start`,
`asking` (confirming an erase), `paused`, `ending`, `failed`, and a hidden state during
play.

Observed buttons: Begin / Continue, Begin again, Go back, Erase and begin again, Resume,
How to play, Lessons, Keep playing, Music on/off, Return to the nearest found shrine, Back
to the forest home, Load it again.

Inferred flow: loading, then start, then play; play and pause alternate; play leads to an
ending screen; a failure to start shows a failed screen with a retry.

### 4. How it is delivered

All Observed in the page source unless marked.

| Topic | What the page does |
|---|---|
| Engine | A Unity web build, started with `createUnityInstance(canvas, {...})`; data, framework and code files are Brotli-compressed (`.data.br`, `.framework.js.br`, `.wasm.br`). |
| Graphics API | Built for WebGPU with WebGL 2 as the fallback (a source comment says so, and the page reports `navigator.gpu ? 'webgpu' : 'webgl2'`). |
| Render resolution | A pixel budget: `ratio = min(devicePixelRatio, sqrt(budget / (innerWidth * innerHeight)))`, with a budget of 1,000,000 pixels on phones and 2,600,000 elsewhere. |
| Phone detection | `navigator.maxTouchPoints > 0`, the media query `(pointer: coarse)` matching, and `(any-pointer: fine)` not matching. |
| Mouse capture | `canvas.requestPointerLock()` when play starts (not on touch devices). |
| Pausing | Losing pointer lock pauses the game; so does hiding the tab; `P` toggles pause. |
| Notches and home bars | The `env(safe-area-inset-*)` values are measured and applied. |
| Saving | One `localStorage` entry holding JSON. |
| Page and game | The page calls into the game with `SendMessage('Session', method, value)` (methods seen: `Go`, `Pause`, `Lesson`); the game calls back through one global function with messages `scene`, `music`, `markers`, `ending`. |
| iOS sound | `navigator.audioSession.type = 'playback'`, so sound plays with the ring switch off. |
| Online features | A count of players who finished, read and written with `fetch`; an e-mail sign-up form; an error-report endpoint. |
| Start and end art | Static images behind the overlay. |

### 5. What could not be determined

Everything that only exists on screen while the game is being played:

- the look of the world and the characters, the camera, the animation;
- enemy types and how they behave; damage and health numbers;
- the layout of any area; the exact form of the HUD;
- music and sound; the story text; how long the game is.

The scrape was taken by a headless browser in which the game did not start (the page
showed its own "could not start in this browser" message), so no frame of gameplay was
ever seen. **None of these unknowns was filled in by guessing at the reference.** Where
the new game needed an answer, it was designed fresh (see [DESIGN.md](DESIGN.md)).

---

## From findings to a design brief

These are the conventions of the *genre*, as the reference shows them, that the new game
also follows:

- a third-person hero whose weapon is a bow that is held to draw and released to loose;
- a steadier, closer aim on the right mouse button;
- a roll, a jump and a close-quarters blow with the bow itself;
- one "act" key that works only when the game offers something to do;
- special arrows chosen during play and paid for from a slowly refilling resource;
- a line of text saying what to do next, markers in the world, and shafts of light over
  the places that matter;
- a practice space that teaches each technique before it is needed;
- a second way of moving, with its own controls (there, flight; here, a war chariot);
- touch controls: left thumb to move, drag to look, a bow button that is held, slid and
  released;
- pausing whenever the mouse is released or the tab is hidden;
- progress kept in the browser;
- a cap on rendered pixels, phone detection by pointer type, respect for safe areas;
- distinct loading, title, pause, ending and failure screens.

## What was deliberately not taken

| | Reference | GANDIVA |
|---|---|---|
| Title | *Ramayana: The Sacred Fires* | *GANDIVA: Arjuna at Kurukshetra* |
| Source text | The Ramayana | The Mahabharata and the Bhagavad Gita |
| Hero | Rama | Arjuna |
| Companion | Jatayu, who is flown | Krishna, who drives the chariot and does not fight |
| Setting | The forest of Dandaka | The plain of Kurukshetra, between two armies |
| Structure | A hub with areas to explore, shrines, fires to relight | Five chapters played in order, each a day of the war, each split into checkpointed stages |
| Core challenge | Traversal with rope and wind arrows, plus combat | Mounted archery against armies, chariots, an elephant and four named champions; story scenes with verses of the Gita |
| Second mode | Flight | Fighting from a moving chariot; stepping down to fight on foot |
| Special arrows | Rope, fire, wind | Five astras the Mahabharata puts in Arjuna's hands: Āgneya, Vāyavya, Vāruṇa, Tvāṣṭra, Aindra |
| Resource | SP | Tejas |
| Objective mark | A gold diamond | A chakra (wheel) glyph |
| Light pillars | Blue, over shrines | Saffron, over objectives |
| Keys | Roll `E`, strike `Q` | Roll `C`, strike `V`, conch `R`, plain arrow `Q`, astras `1` to `5` |
| Engine | Unity (WebGPU / WebGL 2) | Three.js and TypeScript, written from nothing |
| Art and audio | Authored assets | Generated by code at run time: no image, model or sound file is shipped |
| Online | A finish counter, a sign-up form, error reports | None: the game makes no network request after it loads |

Two overlaps are worth naming plainly. Fire and wind appear among both games' special
arrows, and in both a wind arrow knocks enemies off their feet. Elemental arrows are a
commonplace of the genre, and the Āgneya (fire) and Vāyavya (wind) weapons are Arjuna's
in the Mahabharata itself (see [SOURCES.md](SOURCES.md)); their effects, costs and
numbers here are this game's own. The reference's signature mechanics, the rope arrow
that pulls the hero through the air and the wind arrow fired at one's own feet to leap
and slow time, are not in this game.

Nothing was copied from the reference's page source either. The practices in section 4
(pixel budget, pointer-type detection, pause on lock loss, safe-area insets, an audio
session hint for iOS) are common web-game engineering; the implementations in `src/` were
written for this project and share no code with the reference.
