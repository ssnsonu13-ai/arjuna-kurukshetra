# GANDIVA: Arjuna at Kurukshetra

A third-person archery game for the browser. You are Arjuna on five days of the war at Kurukshetra, with one bow, five astras, a conch, and Krishna holding the reins.

**[Play it](https://ssnsonu13-ai.github.io/arjuna-kurukshetra/play/)** · [The Unity edition](https://ssnsonu13-ai.github.io/arjuna-kurukshetra/unity/) · [The site](https://ssnsonu13-ai.github.io/arjuna-kurukshetra/)

Free. It runs in a current browser on a computer or a phone, with nothing to install and no account.

[![Arjuna and Krishna ride across the plain beneath the Hanuman banner](paintings/web/hero-wide-1152.webp)](https://ssnsonu13-ai.github.io/arjuna-kurukshetra/play/)

## What is in it

- **Five chapters in eleven stages**, each chapter a day of the war that ends as the Mahabharata says the day ended: the despair before the first battle, the fall of Bhishma, the elephant Supratika, the vow to kill Jayadratha before sunset, and Karna's wheel.
- **One bow.** Hold to draw and release to loose. How long you hold decides how fast the arrow flies, how far it drops, how hard it hits and whether a shield stops it.
- **Five astras**, called down by name and paid for in tejas: Āgneya, Vāyavya, Vāruṇa, Tvāṣṭra and Aindra.
- **The chariot.** Krishna drives where you tell him, and your hands stay on the bow.
- **Thirty verses of the Bhagavad Gita**, in Devanagari, in transliteration and in English, shown at the moments of the story they fit.
- **A field made by code.** Nothing in play is a stored file: the ground, the figures, the banners, the music and every sound
  are made by the code as you play. The only pictures the game carries are the fourteen paintings on its screens
  (the opening, the chapter cards, the Codex and the faces beside what each warrior says), made with ChatGPT's
  image generator, and the typeface.

![The game in play: the objective, health and tejas, and the belt of astras](site/img/play-1280.jpg)

| Chapter | Day of the war | Stages |
| --- | --- | --- |
| I. The Despair | 1 | The Camp at Dawn · Between the Two Armies |
| II. The Bed of Arrows | 9 and 10 | The Grandsire's Storm · Shikhandi Before You |
| III. The Sworn | 12 | The Oath of the Trigartas · Supratika |
| IV. Before the Sun Sets | 14 | The Vow · A Lake in the Midst of War · Before the Sun Sets |
| V. The Wheel | 17 | The Two Bowmen · The Wheel |

## Controls

| Action | Keyboard and mouse | Touch |
| --- | --- | --- |
| Move | `W` `A` `S` `D` | Left thumb, anywhere on the left half |
| Look and aim | Mouse | Drag on the right half |
| Draw the bow, then loose | Hold the left button, release | Hold the bow button, slide to aim, lift |
| Steady the aim | Hold the right button | – |
| Run | `Shift` | Push the stick to its edge |
| Jump, roll, strike with the bow | `Space`, `C`, `V` | Buttons |
| Blow the conch | `R` | Button |
| Choose an astra | `1` to `5`, or the mouse wheel; `Q` for a plain arrow | Tap the belt |
| Mount, step down, act | `F` | Tap the prompt |
| Pause, mute | `Esc` or `P`, `M` | Button |

The game teaches these as it goes, and the full list is in its menu under *How to play*. Progress is kept in the browser, on your own device.

## How close it is to the texts

The events, the people and their looks come from two texts: the Bhagavad Gita, read in Sanskrit, and the Mahabharata, read in the complete English translation of Kisari Mohan Ganguli (1883–1896).

![The nine named figures of the game, in a row](docs/img/cast.jpg)

- Every verse's Devanagari was compared, letter for letter, with an open dataset of the Gita, and every transliteration was checked by machine against its own Devanagari.
- Every quotation from the Mahabharata in the notes, in the game and on the site is confirmed, word for word, in the section it is cited from.
- A script repeats both checks on every push: `python3 scripts/check_sources.py`.

That proves the quotations are exact. It does not prove that a summary is fair: one translation of one recension was read, and the English of the verses was written for this game. What the game made up because a game needs rules (health, tejas, costs, the plan of the field) is listed, and so is what it leaves out. All of it is in [docs/SOURCES.md](docs/SOURCES.md). If you find a mistake, please [open an issue](https://github.com/ssnsonu13-ai/arjuna-kurukshetra/issues).

## Run it yourself

You need Node 22 or later.

```sh
git clone https://github.com/ssnsonu13-ai/arjuna-kurukshetra.git
cd arjuna-kurukshetra
npm ci
npm run dev
```

Vite prints an address, usually `http://localhost:5173/`. The home page is there and the game is at `/play/`.

```sh
npm run build      # type-checks, then writes the site and the game to dist/
npm run preview    # serves dist/ at http://localhost:4173/
```

`dist/` is a plain static site. Its pages find their files by relative links, so the folder can be served from any path of any web server.

## Checks

| Check | Command | What it shows |
| --- | --- | --- |
| Types | `npm run typecheck` | The code compiles under TypeScript's strict settings |
| Rules | `npm test` | Unit tests of ballistics, damage, astras, the save format, quality selection, the chapter table and the script runner, and of the home page's reading of saved progress against the game's own |
| The game in a browser | `npm run build && npm run e2e` | The built game loads with no errors, every menu opens, each of the five chapters runs from its first line to its last, progress survives a reload, and the same on a phone-sized touch screen |
| The site in a browser | `npm run build && npm run e2e:site` | On six screens from a small phone to a desktop, each at the pixel density such a screen has: the page loads with no errors, nothing moves after it is first drawn, nothing is wider than the screen, every picture is sharp and every link works, the words stand clear of their ground, the moving picture and the trailer play and can be stopped, a returning player is offered the way back in, and *Play now* opens the game |
| Quotations | `python3 scripts/check_sources.py` | Every verse and every quotation agrees with its source, and what the home page says of the game (its chapters, astras, warriors, days and numbers, and the length of its trailer) agrees with the game's own tables and files |
| The site's Sanskrit | `python3 scripts/subset_site_font.py --check` | The small font file made for the home page sets its Sanskrit exactly as the full typeface does |

The browser tests need Playwright's browser once: `npx playwright install chromium`. The font check needs `pip install fonttools brotli uharfbuzz`.

All of them run on every push ([.github/workflows/ci.yml](.github/workflows/ci.yml)), and the site test runs there in Firefox and WebKit as well as Chromium, and once more from a server slowed to the pace of a real one. Each time the site is published, the two browser tests run again on the live pages ([.github/workflows/pages.yml](.github/workflows/pages.yml)).

The browser test of the game proves that every script runs to its end. It says nothing about whether the game is fair or fun. Difficulty was measured with a scripted player that can be hurt, and **no person has play-tested the game yet**. The figures, and the known limits, are in [docs/DESIGN.md](docs/DESIGN.md).

## The Unity edition

The first chapter also exists as a second game, built in **Unity 6** (6000.3 LTS, the Universal Render Pipeline,
the Input System) and played in the browser at [/unity/](https://ssnsonu13-ai.github.io/arjuna-kurukshetra/unity/).
It needs the same sign-in as the main game and a download of about 16 MB.

- Krishna speaks from the chariot, then three waves of Kaurava foot soldiers advance; the third brings a champion.
  Win, or fall and rise to fight the wave again.
- Arjuna, Krishna and the soldiers are the main game's figures, built as rigged models in Blender
  (`tools/unity/`) and moved by Mixamo motion capture through Unity's Humanoid animation. The bow is drawn with
  inverse kinematics; the arrows fly under gravity and stick where they land.
- Keyboard and mouse on a computer; two thumbs and a bow button on a phone held sideways.
- The whole scene is made by code when the game starts (`unity/Assets/Scripts/`), as in the main game.

To rebuild it you need Unity 6000.3 with Web build support and an activated licence, and the Mixamo clips the
game uses in `unity/Assets/Mixamo/` (they are not in the repository; see Making). Then:

```
npx vite-node tools/unity/export-figure.ts arjuna arjuna.json      # also krishna, soldier
blender -b -noaudio -P tools/unity/build_figure.py -- arjuna.json unity/Assets/Resources/Models/Arjuna.fbx 0.35
unity run unity -- -nographics -executeMethod WebBuild.Build -buildOutput Build/web
cp Build/web/Build/web.data.unityweb public/unity/Build/gandiva.data.unityweb   # and the other three files
npm run build
```

## What is where

```
index.html     the home page: one file, with its own styles and scripts
play/          the page the game runs in
site/img/      the pictures on the home page
src/           the game
  core/        the loop and state, input, camera, quality presets, saving
  world/       terrain, the battlefield and its far crowds, sky and sun
  art/         everything that is drawn: figures, horse, chariot, elephant, weapons, banners
  entities/    things that act: the player, soldiers, chariots, elephants, arrows, astras
  combat/      the rules as plain functions: ballistics, damage, astras
  campaign/    the story: a script for each chapter, the verses, the codex
  ui/          HUD, menus, touch controls
  audio/       the synthesiser
tests/         unit tests of the rules, and of the home page's reading of a save
e2e/           browser tests of the built game and the built site
scripts/       the checks on the sources and on the site's font
tools/blender/ the Blender pipeline: rebuilds the heroes' body as a 3D model (bash tools/blender/build.sh),
               and fits Mixamo motion capture to the game's skeleton (bake_clips.py)
unity/         the Unity edition: the Unity project (Assets/Scripts holds the game) and its web page, index.html
tools/unity/   exports the figures from the main game and builds them as rigged FBX models for Unity
public/        the Blender-made models (models/), the Unity edition's built files (unity/Build/), fonts, icons,
               the films on the home page, the picture used for link previews, the not-found page
docs/          design, sources, and the notes on the reference game
```

## Documents

- [docs/DESIGN.md](docs/DESIGN.md): how the game plays, every number in it, how the code is laid out, and how it was tested.
- [docs/SOURCES.md](docs/SOURCES.md): what comes from the Gita and the Mahabharata, cited by book and section, and what the game invented.
- [docs/UNITY-PLAN.md](docs/UNITY-PLAN.md): what moving the whole game to Unity, the engine the reference game uses, would take; the Unity edition is its first step.
- [docs/REVERSE_ENGINEERING.md](docs/REVERSE_ENGINEERING.md): the study of the reference game that set the genre, what could and could not be learned from it, and what was deliberately not taken.

## Making

Made by [ssnsonu13-ai](https://github.com/ssnsonu13-ai) with the help of Claude, Anthropic's AI model.

Arjuna's stance, his run, his walk with the bow drawn, his fall and his kneeling in the first chapter, and the
legs of the foot soldiers who run near the camera, the swordsmen's cuts, and Krishna's nods and gestures as he
speaks from the standing chariot, are motion capture from [Mixamo](https://www.mixamo.com)
(Adobe), fitted to the game's own skeleton in Blender. The bow's draw and loose, the chariot and everything
else still move by the game's own code.

The kind of game it is, a third-person archery game played in the browser and told in chapters, follows *Thaxnay's Ramayana: The Sacred Fires* at thaxnay.com. The home page was first laid out after that site's own and has since been designed afresh. No code, art, sound, text, level or name from the game or its site is used here. The story belongs to the Mahabharata.

## Licence

The code is under the [MIT licence](LICENSE). The typeface, Tiro Devanagari Sanskrit, is under the [SIL Open Font License](public/fonts/OFL.txt). Ganguli's translation is in the public domain. The motion data in `public/models/clips.bin` is made from Mixamo animations and is used as part of the game under Mixamo's terms; it is not covered by the MIT licence, and the original Mixamo files are not in this repository.
