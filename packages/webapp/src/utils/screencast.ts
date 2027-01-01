import { Button, Player } from '@mantou/nes';
import { configure } from 'src/configure';

type PlayerButtons = Partial<Record<Player, readonly Button[]>>;

// Undefined means no game owns the recording overlay. Keep a controller
// for player one even before the first button press, and retain additional
// controllers once seen so releasing a button never changes the layout.
export const gameInputCaptureStore = createStore({
  players: undefined as PlayerButtons | undefined,
});

let owner: GameInputCapture | undefined;

export function clearGameInputCapture(resetPlayers = false) {
  const { players } = gameInputCaptureStore;
  if (!players) return;
  const entries = Object.entries(players);
  if (!entries.some(([, buttons]) => buttons.length) && (!resetPlayers || entries.length === 1)) return;
  gameInputCaptureStore({
    players: resetPlayers ? { [Player.One]: [] } : Object.fromEntries(entries.map(([player]) => [player, []])),
  });
}

// Report already mapped game inputs. This never dispatches game events or
// participates in keyboard mapping; only the recording display consumes it.
export class GameInputCapture {
  connect = () => {
    owner = this;
    gameInputCaptureStore({ players: { [Player.One]: [] } });
    return () => {
      // A route transition can mount the next game before disposing this one.
      if (owner !== this) return;
      owner = undefined;
      gameInputCaptureStore({ players: undefined });
    };
  };

  clear = (player?: Player) => {
    if (owner !== this) return;
    if (player === undefined) {
      clearGameInputCapture();
    } else {
      const { players } = gameInputCaptureStore;
      if (players?.[player]?.length) gameInputCaptureStore({ players: { ...players, [player]: [] } });
    }
  };

  update = (player: Player, button: Button, pressed: boolean) => {
    if (owner !== this || !configure.screencastMode || !configure.windowHasFocus || document.hidden) return;
    if (!Number.isInteger(player) || player < Player.One || player > Player.Four) return;
    if (button === Button.PointerPrimary || button === Button.PointerSecondary || button === Button.Poweroff) return;
    const { players } = gameInputCaptureStore;
    if (!players) return;
    const buttons = players[player] || [];
    if (buttons.includes(button) === pressed) return;
    gameInputCaptureStore({
      players: {
        ...players,
        [player]: pressed ? [...buttons, button] : buttons.filter((value) => value !== button),
      },
    });
  };
}
