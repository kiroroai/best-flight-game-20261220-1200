# Emberline: water-bomber firewatch over the pine ridges

[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/kiroroai/best-flight-game-20261220-1200/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/kiroroai/best-flight-game-20261220-1200/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

Emberline is a flight game about flying a yellow amphibious water bomber over
pine ridges that are catching fire. Scoop water low over the lake, climb to
the fire line, judge the wind, and drop where the teal marker says the water
will fall. Then turn back for another load before the line spreads, the
clock runs out, or the heat takes the hull apart.

## What is in the game

- 12 named sorties across 4 pine valleys: Cinder Creek, Widow Pine, Ashford
  Ridge and Lantern Lake, each with its own lake, ridge and dusk light.
- 3 smoke fronts: crosswind that pushes drops sideways, a smoke column that
  shakes the aircraft, and an ember storm that starts spot fires.
- 10 hangar refits bought with sortie pay, each changing a real statistic:
  tank size, scoop rate, stall speed, heat resistance, thrust, turn rate,
  fuel, drop power, radio ring calls and night lamps.
- 20 feats, from First Drop to Last Light Out.
- A flight model with throttle, pitch, roll, stall, wind drift, smoke
  turbulence, fuel burn, heat damage and runway landings for repair.
- A tower radio that watches the same state you fly: wind shifts that
  really move the drop drift, scoop guidance by bearing and altitude,
  fire spread warnings, and a glidepath call on final approach that
  matches the PAPI units beside the touchdown zone.
- Lit instruments: compass tape with heading, speed and altitude tapes,
  artificial horizon, vertical speed gauge, valley mini-map with lake,
  fire line, runway and target ring, throttle, fuel, tank and hull
  gauges, plus a lit cockpit gauge strip and PAPI runway lights at dusk.
- WebAudio sound made in code: twin engines, scoop water, drop whoosh,
  stall alarm, radio clicks and a hangar bell. No audio files.

## Controls

- W/S or Up/Down: pitch. A/D or Left/Right: roll and turn.
- Shift and Control: throttle up and down. Mouse steers, wheel sets
  throttle, click drops water.
- Space: drop water. P: pause. R: restart sortie. H: hangar. M: mute.
- In the hangar, Tab switches between the sortie list and the refit list,
  W/S chooses, and Enter flies or fits the refit.

Scoop by flying low and steady over the lake ring until the tank fills.
Drop with Space and watch the predicted fall marker, not the flames.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser. The game is plain
static files under `game/` with no build step and no network requests.

Screenshot poses are built in: `?shot=cover`, `?shot=scoop`,
`?shot=hangar` and `?shot=night` freeze one real game state each. The
night pose sits on a straight final approach: the bomber centred low
in the frame, the lit runway narrowing ahead, threshold stripes, edge
lights and the four PAPI units beside the touchdown zone.

## Layout

- `game/src/missions.js`: valleys, sorties, fronts, refits and feats.
- `game/src/world.js`: seeded terrain, lake, runway and chase camera.
- `game/src/aircraft.js`: flight model and the water bomber drawing.
- `game/src/fireline.js`: fire spread, smoke, embers, drop prediction and water.
- `game/src/radio.js`: tower calls, wind shifts, scoop and approach guidance.
- `game/src/hud.js`: compass, tapes, gauges and warnings.
- `game/src/hangar.js`: season map, sortie list, refits and feats.
- `game/src/audio.js` and `game/src/input.js`: sound and controls.
- `game/src/main.js`: the loop that ties a sortie together.
- `main.ts`: hands `game/` and `screenshots/` in and writes the dossier.
