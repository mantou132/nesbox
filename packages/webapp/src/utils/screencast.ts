import { Button, Player } from '@mantou/nes';
import { configure } from 'src/configure';

// Undefined means that no game owns the capture overlay (ordinary keyboard
// capture); an empty array means the game is active but no buttons are held.
export const gameInputCaptureStore = createStore({ keys: undefined as string[] | undefined });

const buttonLabels: Partial<Record<Button, string>> = {
  [Button.JoypadUp]: '↑',
  [Button.JoypadDown]: '↓',
  [Button.JoypadLeft]: '←',
  [Button.JoypadRight]: '→',
  [Button.JoypadA]: 'A',
  [Button.JoypadB]: 'B',
  [Button.JoypadC]: 'C',
  [Button.JoypadTurboA]: 'Turbo A',
  [Button.JoypadTurboB]: 'Turbo B',
  [Button.JoypadTurboC]: 'Turbo C',
  [Button.Start]: 'Start',
  [Button.Select]: 'Select',
  [Button.Reset]: 'Reset',
  [Button.PointerPrimary]: 'Mouse 1',
  [Button.PointerSecondary]: 'Mouse 2',
};

const playerLabels: Record<Player, string> = {
  [Player.One]: 'P1',
  [Player.Two]: 'P2',
  [Player.Three]: 'P3',
  [Player.Four]: 'P4',
};

let owner: GameInputCapture | undefined;

export function clearGameInputCapture() {
  if (gameInputCaptureStore.keys?.length) gameInputCaptureStore({ keys: [] });
}

// Report an already mapped game input. This never dispatches game events or
// participates in keyboard mapping, so it cannot change the controls.
export class GameInputCapture {
  connect = () => {
    owner = this;
    gameInputCaptureStore({ keys: [] });
    return () => {
      // A route transition can mount the next stage before disposing this one.
      if (owner !== this) return;
      owner = undefined;
      gameInputCaptureStore({ keys: undefined });
    };
  };

  clear = (player?: Player) => {
    if (owner !== this) return;
    if (player === undefined) {
      clearGameInputCapture();
    } else {
      const previous = gameInputCaptureStore.keys!;
      const keys = previous.filter((key) => !key.startsWith(`${playerLabels[player]} `));
      if (keys.length !== previous.length) gameInputCaptureStore({ keys });
    }
  };

  update = (player: Player, button: Button, pressed: boolean) => {
    if (owner !== this || !configure.screencastMode || !configure.windowHasFocus || document.hidden) return;
    const buttonLabel = buttonLabels[button];
    const playerLabel = playerLabels[player];
    if (!buttonLabel || !playerLabel) return;
    const key = `${playerLabel} ${buttonLabel}`;
    const keys = gameInputCaptureStore.keys!;
    if (keys.includes(key) === pressed) return;
    gameInputCaptureStore({ keys: pressed ? [...keys, key] : keys.filter((value) => value !== key) });
  };
}
