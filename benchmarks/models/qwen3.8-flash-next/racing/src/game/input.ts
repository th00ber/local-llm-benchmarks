/**
 * Keyboard + button input.
 */

export interface InputState {
  throttle: boolean;
  brake: boolean;
  left: boolean;
  right: boolean;
  restart: boolean;
}

export function createInput(): InputState {
  const state: InputState = { throttle: false, brake: false, left: false, right: false, restart: false };

  const keyMap: Record<string, keyof InputState> = {
    KeyW: "throttle",
    KeyZ: "throttle", // AZERTY
    ArrowUp: "throttle",
    KeyS: "brake",
    ArrowDown: "brake",
    KeyQ: "left",
    KeyA: "left", // QWERTY
    ArrowLeft: "left",
    KeyD: "right",
    ArrowRight: "right",
    KeyR: "restart",
  };

  window.addEventListener("keydown", (e) => {
    const action = keyMap[e.code];
    if (action) {
      state[action] = true;
      e.preventDefault();
    }
  });
  window.addEventListener("keyup", (e) => {
    const action = keyMap[e.code];
    if (action) state[action] = false;
  });
  window.addEventListener("blur", () => {
    state.throttle = state.brake = state.left = state.right = false;
  });

  return state;
}
