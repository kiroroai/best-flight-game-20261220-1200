// Emberline controls: keyboard and mouse together. Keys give direct pitch,
// roll and throttle; the mouse steers toward the pointer and the wheel sets
// throttle, so either hand can fly the whole sortie.

export class FlightControls {
  constructor(canvas, onAction) {
    this.keys = new Set();
    this.mouseSteer = null;
    this.onAction = onAction;
    this.canvas = canvas;
    this.bindKeyboard();
    this.bindMouse();
  }

  bindKeyboard() {
    window.addEventListener("keydown", (event) => {
      const key = event.key.toLowerCase();
      if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) {
        event.preventDefault();
      }
      if (!event.repeat) {
        if (key === " ") this.onAction("drop");
        else if (key === "p" || key === "escape") this.onAction("pause");
        else if (key === "enter") this.onAction("confirm");
        else if (key === "tab") { event.preventDefault(); this.onAction("switch-list"); }
        else if (key === "m") this.onAction("mute");
        else if (key === "r") this.onAction("restart");
        else if (key === "h") this.onAction("hangar");
      }
      this.keys.add(key);
      if (key === "shift") this.keys.add("shift");
      if (key === "control") this.keys.add("control");
    });
    window.addEventListener("keyup", (event) => {
      this.keys.delete(event.key.toLowerCase());
    });
    window.addEventListener("blur", () => this.keys.clear());
  }

  bindMouse() {
    this.canvas.addEventListener("pointermove", (event) => {
      const rect = this.canvas.getBoundingClientRect();
      this.mouseSteer = {
        roll: ((event.clientX - rect.left) / rect.width - 0.5) * 2.2,
        pitch: (0.52 - (event.clientY - rect.top) / rect.height) * 1.7,
        at: performance.now(),
      };
    });
    this.canvas.addEventListener("pointerdown", (event) => {
      this.canvas.focus();
      this.onAction(event.button === 2 ? "confirm" : "drop-or-confirm");
    });
    this.canvas.addEventListener("contextmenu", (event) => event.preventDefault());
    this.canvas.addEventListener("wheel", (event) => {
      event.preventDefault();
      this.onAction(event.deltaY < 0 ? "throttle-up" : "throttle-down");
    }, { passive: false });
  }

  readFlightInput() {
    const has = (...names) => names.some((name) => this.keys.has(name));
    let pitch = 0;
    let roll = 0;
    if (has("w", "arrowup")) pitch += 1;
    if (has("s", "arrowdown")) pitch -= 1;
    if (has("a", "arrowleft")) roll -= 1;
    if (has("d", "arrowright")) roll += 1;
    const mouseFresh = this.mouseSteer && performance.now() - this.mouseSteer.at < 2600;
    if (pitch === 0 && roll === 0 && mouseFresh) {
      const deadzone = (value) => (Math.abs(value) < 0.08 ? 0 : value);
      pitch = Math.max(-1, Math.min(1, deadzone(this.mouseSteer.pitch)));
      roll = Math.max(-1, Math.min(1, deadzone(this.mouseSteer.roll)));
    }
    let throttleDelta = 0;
    if (has("shift")) throttleDelta += 1;
    if (has("control")) throttleDelta -= 1;
    return { pitch, roll, throttleDelta, turbulenceFactor: 0 };
  }

  readMenuMove() {
    const has = (...names) => names.some((name) => this.keys.has(name));
    return {
      up: has("w", "arrowup"),
      down: has("s", "arrowdown"),
      left: has("a", "arrowleft"),
      right: has("d", "arrowright"),
    };
  }

  consumeMenuKeys() {
    for (const key of ["w", "s", "a", "d", "arrowup", "arrowdown", "arrowleft", "arrowright"]) {
      this.keys.delete(key);
    }
  }
}

export const CONTROL_HELP = [
  "W / S or Up / Down: pitch",
  "A / D or Left / Right: roll and turn",
  "Shift / Control: throttle up and down",
  "Mouse: steer, wheel: throttle, click: drop",
  "Space: drop water    P: pause    R: restart sortie",
  "H: back to hangar    M: mute",
];
