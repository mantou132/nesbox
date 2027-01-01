// Move the blue square with the direction buttons to collect red targets.
const width = 160;
const height = 160;
const size = 8;
const pixels = new Uint8ClampedArray(width * height * 4);
const silence = new Float32Array(735);
const { nesbox } = globalThis;
const { players, buttons } = nesbox;

const initialState = () => ({ x: 16, y: 16, targetX: 120, targetY: 120 });
let state = initialState();

function square(x, y, color) {
  for (let dy = 0; dy < size; dy++) {
    for (let dx = 0; dx < size; dx++) {
      pixels.set(color, ((y + dy) * width + x + dx) * 4);
    }
  }
}

function getVideoFrame() {
  const pressed = (button) => nesbox.isPressed(players.One, button);
  state.x += Number(pressed(buttons.JoypadRight)) - Number(pressed(buttons.JoypadLeft));
  state.y += Number(pressed(buttons.JoypadDown)) - Number(pressed(buttons.JoypadUp));
  state.x = Math.max(0, Math.min(width - size, state.x));
  state.y = Math.max(0, Math.min(height - size, state.y));

  if (Math.abs(state.x - state.targetX) < size && Math.abs(state.y - state.targetY) < size) {
    state.targetX = (state.targetX + 37) % (width - size + 1);
    state.targetY = (state.targetY + 53) % (height - size + 1);
  }

  pixels.fill(255);
  square(state.targetX, state.targetY, [230, 60, 70, 255]);
  square(state.x, state.y, [40, 100, 220, 255]);
  return pixels;
}

nesbox.init({
  width,
  height,
  getVideoFrame,
  getAudioFrame: () => silence,
  getState: () => ({ ...state }),
  setState: (saved) => {
    state = saved ? { ...saved } : initialState();
  },
});
