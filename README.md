# Red Snow Ronin

A 3D endless runner for the browser. You are a samurai with a price on your head, sprinting through a red winter night with bandits right behind you. Jump, slide and slash through the street, throw shuriken by typing number combos, and ride a dragon over the rooftops.

**Play it here: [tinytrex02.github.io/red-snow-ronin](https://tinytrex02.github.io/red-snow-ronin/)** (computer or phone, nothing to install)

![The ronin running towards a festival dragon that snakes across a snowy city street](docs/screenshot.jpg)

| | |
| --- | --- |
| ![A bandit blocks the road with the combo 3 4 1 above his head](docs/duel.jpg) **Duels.** Type the numbers to throw shuriken before he lunges. | ![Riding a red dragon above temple roofs towards a pagoda](docs/dragon-ride.jpg) **Dragon ride.** Grab a pearl and fly over the city. |
| ![The Oni in front of a huge red moon](docs/red-moon.jpg) **Red Moon and the Oni.** Smash through everything, then face the boss. | ![Title screen with the ronin beside a petrol station](docs/title.jpg) **Title screen.** Spend your coins on new robes. |

## Controls

| Action | Keyboard | Phone |
| --- | --- | --- |
| Change lane | Left / right arrows, or A / D | Swipe sideways |
| Jump | Up arrow, W or Space | Swipe up |
| Slide | Down arrow or S | Swipe down |
| Slash | F or J | Tap |
| Throw shuriken | 1 to 4 | Tap the numbers |
| Red Moon | E or left Shift | Tap the moon |
| Pause | P or Esc | Pause button |
| Mute | M | Sound button in the menu |

## How it works

- **The chase:** trip once and the bandits catch up. Trip again while they are close and the run is over. Hitting a car or tram head-on ends it at once.
- **The street:** jump barriers, slide under banners, cut bamboo fences, grind rails, and take snow ramps onto tram roofs.
- **Festival dragons:** jump where the body dips and slide where it arches.
- **Ambushes:** bikers charge from behind, arrows rain on marked spots, and umbrella ghosts hop down the road.
- **The Oni:** dodge the glowing lanes, then hit him with a combo while he is open. He takes three.
- **Red Moon:** close calls, kills and coins fill your focus. When it is full, nothing can stop you for six seconds.
- **Score:** kills, cuts and close calls raise the multiplier, up to ×10. Tripping halves it.

| Pickup | What it does |
| --- | --- |
| Skateboard | Higher jumps, and it takes one crash for you |
| Umbrella | Hold jump to glide |
| Lucky cat | Pulls in every coin |
| Dragon pearl | Calls the dragon |

There are four districts, one every 620 m: Midnight highway, Tram street, Concrete city and Temple of snow. Coins, robes and your best score are saved in the browser.

## Run locally

The game is static files with no build step. Serve the folder and open it in a browser:

```sh
git clone https://github.com/TinyTrex02/red-snow-ronin.git
cd red-snow-ronin
python3 -m http.server 8000
```

Then go to http://localhost:8000. You need to be online, because Three.js and the fonts load from CDNs.

## Code

| File | Purpose |
| --- | --- |
| `index.html` | Page, menus, HUD and styles |
| `js/world.js` | Three.js scene, shaders, wet road reflections, snow, and every model |
| `js/game.js` | Rules, course generation, enemies, input, camera and game loop |
| `js/audio.js` | Synthesised music and sound effects (Web Audio) |

All models, textures and sounds are generated in code. There are no asset files.

## Credits

Built with [Three.js](https://threejs.org). The mood is inspired by the [Nocturne series](https://www.instagram.com/p/DhX8iR-E6We/) by [@_artsopolis](https://www.instagram.com/_artsopolis/). None of their images are used in the game.
