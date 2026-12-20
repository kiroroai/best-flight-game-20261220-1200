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
      // Mid-drop, banked hard toward the ring: the water curtain is
      // already falling from the belly to the flames, the tarn and its
      // creek sit right of the fire line, smoke and embers rise off
      // the ridge ahead.
      plane.x = layout.fire.x - 540;
      plane.z = layout.fire.z - 1280;
      plane.alt = 306;
      plane.heading = 0.36;
      plane.pitch = 0.05;
      plane.roll = -0.54;
      plane.speed = 132;
      plane.throttle = 0.78;
      plane.tank = 0.46;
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
      // straight north down the strip, low on the glidepath. The runway
      // fills the middle of the frame as a trapezoid narrowing to the
      // horizon, with the bomber small and centred below it.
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
