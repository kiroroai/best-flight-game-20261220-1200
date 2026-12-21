// Emberline screenshot poses. A pose freezes one real game state at a fixed
// time with a fixed seed, so the four screenshots are honest renders of the
// game itself: cover drop run, lake scoop, hangar season board, and the
// banked turn onto final approach to the home runway at dusk.

export const SHOT_POSES = {
  cover: {
    sortieIndex: 4,
    mode: "flying",
    time: 14.25,
    place(layout, plane) {
      plane.x = layout.fire.x - 500;
      plane.z = layout.fire.z - 1470;
      plane.alt = 302;
      plane.heading = 0.33;
      plane.pitch = 0.07;
      plane.roll = -0.38;
      plane.speed = 132;
      plane.throttle = 0.78;
      plane.tank = 0.92;
      plane.fuel = 0.74;
      plane.hull = 0.93;
    },
  },
  scoop: {
    sortieIndex: 1,
    mode: "flying",
    time: 9.5,
    place(layout, plane) {
      plane.x = layout.lake.x - 30;
      plane.z = layout.lake.z - 250;
      plane.alt = 84;
      plane.heading = 0.01;
      plane.pitch = 0.02;
      plane.roll = 0.04;
      plane.speed = 104;
      plane.throttle = 0.86;
      plane.tank = 0.27;
      plane.fuel = 0.82;
      plane.hull = 1;
      plane.scooping = true;
    },
  },
  hangar: {
    sortieIndex: 4,
    mode: "hangar",
    time: 3,
    place() {},
  },
  night: {
    sortieIndex: 9,
    mode: "flying",
    time: 21.75,
    place(layout, plane) {
      // Base leg at last light: south-west of the threshold, banked left
      // in the turn onto final, heading north-east so the lit strip lies
      // diagonal ahead to the right: threshold bar, edge lights, PAPI
      // units beside the touchdown zone, the lake and the fire ridge
      // beyond. The banked bomber is the subject; the runway is where
      // the turn is taking it.
      plane.x = layout.runway.x - 260;
      plane.z = layout.runway.z - layout.runway.length / 2 - 620;
      plane.alt = 170;
      plane.heading = 0.38;
      plane.pitch = -0.02;
      plane.roll = -0.4;
      plane.speed = 108;
      plane.throttle = 0.52;
      plane.tank = 0.03;
      plane.fuel = 0.28;
      plane.hull = 0.81;
    },
  },
};

export function readShotPose(search) {
  const params = new URLSearchParams(search);
  const name = params.get("shot");
  if (!name || !SHOT_POSES[name]) return null;
  return { name, pose: SHOT_POSES[name] };
}
