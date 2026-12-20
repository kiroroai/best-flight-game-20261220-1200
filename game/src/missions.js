// Emberline season data: four pine valleys, twelve named sorties, three smoke
// fronts, ten hangar refits that change real flight statistics, and twenty
// feats. Everything the hangar screen lists is read from here, and the flight
// model reads the same numbers, so a refit bought in the hangar is felt in
// the air on the next sortie.

export const VALLEYS = [
  { id: "cinder-creek", name: "Cinder Creek", lake: "Cinder Lake", ridge: "low pine benches", hue: "#2e5a3c" },
  { id: "widow-pine", name: "Widow Pine", lake: "Widowmere", ridge: "tall widow pines", hue: "#24482f" },
  { id: "ashford-ridge", name: "Ashford Ridge", lake: "Ashford Reservoir", ridge: "rocky ash slopes", hue: "#3d5a34" },
  { id: "lantern-lake", name: "Lantern Lake", lake: "Lantern Lake", ridge: "dusk lantern pines", hue: "#1e4034" },
];

export const FRONTS = [
  {
    id: "crosswind",
    name: "Crosswind front",
    brief: "A steady side wind pushes the drop sideways. Aim upwind of the flames.",
    wind: 14,
    turbulence: 0.15,
    emberRate: 0,
  },
  {
    id: "smoke-column",
    name: "Smoke column",
    brief: "Rising smoke over the fire line shakes the aircraft and hides the ring.",
    wind: 6,
    turbulence: 0.85,
    emberRate: 0.1,
  },
  {
    id: "ember-storm",
    name: "Ember storm",
    brief: "Wind carries embers ahead of the line and starts spot fires.",
    wind: 20,
    turbulence: 0.45,
    emberRate: 0.5,
  },
];

// fireCells: burning cells at launch. spread: seconds between spread steps.
// contain: share of the line that must be dark to win. clock: sortie seconds.
// dusk: 0 is midday, 1 is full dusk. lakeGap: how far the scoop run sits.
export const SORTIES = [
  { id: "first-smoke", valley: 0, name: "First Smoke", front: 0, fireCells: 7, spread: 26, contain: 0.8, clock: 300, dusk: 0.1, lakeGap: 1500, reward: 120, brief: "A campfire left burning on the creek bench. Learn the scoop and the drop." },
  { id: "creek-bend", valley: 0, name: "Creek Bend", front: 0, fireCells: 10, spread: 23, contain: 0.82, clock: 300, dusk: 0.2, lakeGap: 1700, reward: 150, brief: "Fire creeping around the bend toward the lookout trail." },
  { id: "bench-fire", valley: 0, name: "Bench Fire", front: 1, fireCells: 13, spread: 21, contain: 0.85, clock: 290, dusk: 0.3, lakeGap: 1800, reward: 190, brief: "Smoke column standing over the bench. Fly the ring, trust the radio." },
  { id: "widow-line", valley: 1, name: "The Widow Line", front: 0, fireCells: 12, spread: 22, contain: 0.85, clock: 300, dusk: 0.25, lakeGap: 1900, reward: 210, brief: "A line of widow pines torching one by one along the ridge." },
  { id: "widowmere-scoop", valley: 1, name: "Widowmere Scoop", front: 1, fireCells: 15, spread: 20, contain: 0.86, clock: 290, dusk: 0.4, lakeGap: 2100, reward: 250, brief: "Long scoop run on Widowmere, short window over the flames." },
  { id: "ember-rain", valley: 1, name: "Ember Rain", front: 2, fireCells: 14, spread: 19, contain: 0.87, clock: 280, dusk: 0.5, lakeGap: 2000, reward: 290, brief: "Embers raining ahead of the line. Chase the spot fires early." },
  { id: "ashford-slopes", valley: 2, name: "Ashford Slopes", front: 0, fireCells: 16, spread: 19, contain: 0.88, clock: 290, dusk: 0.35, lakeGap: 2200, reward: 320, brief: "Rocky slopes, thin air, and a fire that runs uphill fast." },
  { id: "reservoir-run", valley: 2, name: "Reservoir Run", front: 2, fireCells: 18, spread: 18, contain: 0.88, clock: 280, dusk: 0.55, lakeGap: 2400, reward: 360, brief: "The reservoir is far and the ember storm is not waiting." },
  { id: "ash-crown", valley: 2, name: "Crown of Ash", front: 1, fireCells: 20, spread: 17, contain: 0.9, clock: 270, dusk: 0.65, lakeGap: 2300, reward: 410, brief: "Crown fire in the tall ash pines, smoke to the cloud base." },
  { id: "lantern-dusk", valley: 3, name: "Lantern Dusk", front: 0, fireCells: 18, spread: 18, contain: 0.9, clock: 280, dusk: 0.8, lakeGap: 2200, reward: 440, brief: "Dusk patrol over Lantern Lake. The runway lights are your way home." },
  { id: "lantern-storm", valley: 3, name: "Lantern Storm", front: 2, fireCells: 22, spread: 16, contain: 0.92, clock: 270, dusk: 0.9, lakeGap: 2500, reward: 500, brief: "An ember storm at last light. Every drop has to count." },
  { id: "last-light", valley: 3, name: "Last Light", front: 1, fireCells: 26, spread: 15, contain: 0.94, clock: 260, dusk: 1, lakeGap: 2600, reward: 600, brief: "The whole ridge is lit and the sun is gone. Hold the line." },
];

// stat keys are applied by applyRefits() below and read by the flight model.
export const REFITS = [
  { id: "big-tank", name: "Belly tank, 6,000 L", cost: 180, stat: "tankLitres", delta: 1500, note: "Half again as much water per drop." },
  { id: "fast-scoop", name: "Fast scoop probes", cost: 140, stat: "scoopRate", delta: 0.7, note: "Fill the tank in one short pass over the lake." },
  { id: "wide-wing", name: "Wide-span wing", cost: 200, stat: "stallSpeed", delta: -7, note: "Slower stall, gentler scoop runs." },
  { id: "radio-tower", name: "Radio tower link", cost: 120, stat: "ringLead", delta: 1, note: "The tower calls wind and ring position on approach." },
  { id: "heat-shield", name: "Heat shield belly", cost: 170, stat: "heatResist", delta: 0.55, note: "Fly lower over the flames, take less heat damage." },
  { id: "strong-engine", name: "Uprated engines", cost: 260, stat: "thrust", delta: 0.35, note: "Climb out heavy with a full tank." },
  { id: "big-rudder", name: "Enlarged rudder", cost: 130, stat: "turnRate", delta: 0.3, note: "Tighter turns back to the lake." },
  { id: "fuel-bladder", name: "Auxiliary fuel bladder", cost: 150, stat: "fuelMinutes", delta: 2.5, note: "Longer sorties before the gauge runs dry." },
  { id: "foam-load", name: "Foam concentrate", cost: 220, stat: "dropPower", delta: 0.5, note: "Each litre knocks down more fire." },
  { id: "night-lamps", name: "Night scoop lamps", cost: 110, stat: "nightVision", delta: 1, note: "Brighter ring and runway lights at dusk." },
];

export const FEATS = [
  { id: "first-drop", name: "First Drop", rule: "Land a drop on the fire line" },
  { id: "clean-scoop", name: "Clean Scoop", rule: "Fill the tank in one lake pass" },
  { id: "full-tank", name: "Full Tank", rule: "Leave the lake at 100 percent" },
  { id: "ring-center", name: "Ring Center", rule: "Drop inside the inner ring" },
  { id: "two-cells", name: "Two Cells Dark", rule: "One drop darkens two fire cells" },
  { id: "three-cells", name: "Three Cells Dark", rule: "One drop darkens three fire cells" },
  { id: "low-pass", name: "Low Pass", rule: "Cross the fire line under 120 m" },
  { id: "heat-kiss", name: "Heat Kiss", rule: "Take heat damage and keep flying" },
  { id: "stall-recovery", name: "Stall Recovery", rule: "Recover from a stall warning" },
  { id: "crosswind-drop", name: "Crosswind Drop", rule: "Hit the line in a crosswind front" },
  { id: "smoke-drop", name: "Smoke Drop", rule: "Hit the line inside a smoke column" },
  { id: "spot-fire", name: "Spot Fire Out", rule: "Darken a spot fire from an ember storm" },
  { id: "quick-turn", name: "Quick Turn", rule: "Scoop again within 45 seconds of a drop" },
  { id: "dry-run", name: "Dry Run Home", rule: "Land with under 10 percent fuel" },
  { id: "soft-landing", name: "Soft Landing", rule: "Touch the runway under 95 knots" },
  { id: "valley-clear", name: "Valley Clear", rule: "Finish all three sorties in one valley" },
  { id: "season-half", name: "Half Season", rule: "Finish six sorties" },
  { id: "season-done", name: "Season Done", rule: "Finish all twelve sorties" },
  { id: "hangar-full", name: "Full Hangar", rule: "Fit all ten refits" },
  { id: "last-light-out", name: "Last Light Out", rule: "Win the Last Light sortie" },
];

export const BASE_STATS = {
  tankLitres: 4500,
  scoopRate: 1,
  stallSpeed: 82,
  ringLead: 0,
  heatResist: 0,
  thrust: 1,
  turnRate: 1,
  fuelMinutes: 6,
  dropPower: 1,
  nightVision: 0,
};

export function applyRefits(fittedIds) {
  const stats = { ...BASE_STATS };
  for (const refit of REFITS) {
    if (fittedIds.includes(refit.id)) stats[refit.stat] += refit.delta;
  }
  return stats;
}

export function sortieByIndex(index) {
  return SORTIES[Math.max(0, Math.min(SORTIES.length - 1, index))];
}

export function frontForSortie(sortie) {
  return FRONTS[sortie.front];
}

export function valleyForSortie(sortie) {
  return VALLEYS[sortie.valley];
}
