// Emberline screenshot poses. A pose freezes one real game state at a fixed
// time with a fixed seed, so the four screenshots are honest renders of the
// game itself: cover drop run, lake scoop, hangar season board, and the
// straight dusk final approach to the home runway.

export const SHOT_POSES = {
  cover: {
    sortieIndex: 4,
    mode: "flying",
    time: 14.25,
    place(layout, plane) {
      // Banked toward the ring on the drop run, tank full, water not
      // yet away: the bomber and the fire ring are the two subjects,
      // with clear air between them so both read at thumbnail size.
      plane.x = layout.fire.x - 520;
      plane.z = layout.fire.z - 1380;
      plane.alt = 304;
      plane.heading = 0.34;
      plane.pitch = 0.06;
      plane.roll = -0.44;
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
      // On the extended centreline, south of the threshold and heading
      // straight north down the strip, low on the glidepath and close
      // enough that the lit runway fills the middle of the frame with
      // the bomber large in the foreground below it.
      plane.x = layout.runway.x;
      plane.z = layout.runway.z - layout.runway.length / 2 - 310;
      plane.alt = 88;
      plane.heading = 0;
      plane.pitch = -0.035;
      plane.roll = 0.03;
      plane.speed = 104;
      plane.throttle = 0.48;
      plane.tank = 0.18;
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
