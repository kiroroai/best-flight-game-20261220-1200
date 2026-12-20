// Emberline screenshot poses. A pose freezes one real game state at a fixed
// time with a fixed seed, so the four screenshots are honest renders of the
// game itself: cover drop run, lake scoop, hangar season board, dusk return.

export const SHOT_POSES = {
  cover: {
    sortieIndex: 4,
    mode: "flying",
    time: 14.25,
    place(layout, plane) {
      plane.x = layout.fire.x - 40;
      plane.z = layout.fire.z - 980;
      plane.alt = 392;
      plane.heading = 0.03;
      plane.pitch = 0.06;
      plane.roll = -0.14;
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
      plane.z = layout.lake.z - 430;
      plane.alt = 88;
      plane.heading = 0.02;
      plane.pitch = 0.02;
      plane.roll = 0.08;
      plane.speed = 104;
      plane.throttle = 0.86;
      plane.tank = 0.58;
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
      plane.x = layout.runway.x + 450;
      plane.z = layout.runway.z - 1250;
      plane.alt = 330;
      plane.heading = 0.05;
      plane.pitch = -0.04;
      plane.roll = 0.1;
      plane.speed = 112;
      plane.throttle = 0.62;
      plane.tank = 0.24;
      plane.fuel = 0.31;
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
