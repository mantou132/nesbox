import { Button } from '@mantou/nes';

export const agentButtons = {
  up: Button.JoypadUp,
  down: Button.JoypadDown,
  left: Button.JoypadLeft,
  right: Button.JoypadRight,
  a: Button.JoypadA,
  b: Button.JoypadB,
  c: Button.JoypadC,
  'turbo-a': Button.JoypadTurboA,
  'turbo-b': Button.JoypadTurboB,
  'turbo-c': Button.JoypadTurboC,
  start: Button.Start,
  select: Button.Select,
};

type AgentButton = keyof typeof agentButtons;
type Step = { buttons: AgentButton[]; frames: number };
type Result = { completed: boolean; frames: number; error?: string };

const maxSteps = 12;
const maxFrames = 120;
const timeout = 10000;

export const agentGameInputSchema = {
  type: 'object',
  properties: {
    steps: {
      type: 'array',
      minItems: 1,
      maxItems: maxSteps,
      items: {
        type: 'object',
        properties: {
          buttons: {
            type: 'array',
            items: { type: 'string', enum: Object.keys(agentButtons) },
            uniqueItems: true,
            description: 'Buttons held together. An empty array releases all buttons and waits.',
          },
          frames: { type: 'integer', minimum: 1, maximum: maxFrames },
        },
        required: ['buttons', 'frames'],
        additionalProperties: false,
      },
      description: 'Consecutive input steps, totaling at most 120 emulation frames (about two seconds).',
    },
  },
  required: ['steps'],
  additionalProperties: false,
};

function parseSteps(input: unknown): Step[] | undefined {
  if (!Array.isArray(input) || !input.length || input.length > maxSteps) return;
  let total = 0;
  const steps: Step[] = [];
  for (const value of input) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return;
    const { buttons, frames } = value;
    if (
      Object.keys(value).some((key) => key !== 'buttons' && key !== 'frames') ||
      !Array.isArray(buttons) ||
      buttons.length > Object.keys(agentButtons).length ||
      !buttons.every((button) => typeof button === 'string' && Object.hasOwn(agentButtons, button)) ||
      new Set(buttons).size !== buttons.length ||
      !Number.isInteger(frames) ||
      frames < 1 ||
      frames > maxFrames ||
      (total += frames) > maxFrames
    ) {
      return;
    }
    steps.push({ buttons: [...buttons], frames });
  }
  return steps;
}

type Execution = {
  steps: Step[];
  remaining: number;
  frames: number;
  held: Set<AgentButton>;
  setButton: (button: Button, pressed: boolean) => void;
  available: () => boolean;
  resolve: (result: Result) => void;
  deadline: number;
  timer: ReturnType<typeof setTimeout>;
};

/** A short, exclusive P1 input sequence driven by actual emulation frames. */
export class AgentGameInput {
  #execution?: Execution;
  #manualButtons = new Map<Button, () => void>();

  get busy() {
    return !!this.#execution;
  }

  get manualActive() {
    return this.#manualButtons.size > 0;
  }

  manualPress(button: Button, release: () => void) {
    this.cancel('Manual input took over');
    this.#manualButtons.set(button, release);
  }

  manualRelease(button: Button) {
    this.cancel('Manual input took over');
    this.#manualButtons.delete(button);
  }

  cancel(error: string) {
    this.#finish(error);
  }

  reset(error: string, discardGame = false) {
    this.cancel(error);
    // A pointer/gamepad may lose its release event on blur. Release the actual
    // game input before clearing the tracking; keep failed releases blocking
    // agent control until they succeed or the old game is discarded.
    for (const [button, release] of this.#manualButtons) {
      try {
        release();
        this.#manualButtons.delete(button);
      } catch {
        if (discardGame) this.#manualButtons.delete(button);
      }
    }
  }

  connect() {
    const controller = new AbortController();
    const { signal } = controller;
    window.addEventListener('blur', () => this.reset('Game lost focus'), { signal });
    document.addEventListener(
      'visibilitychange',
      () => {
        if (document.hidden) this.reset('Game is hidden');
      },
      { signal },
    );
    return () => {
      controller.abort();
      this.reset('Game closed', true);
    };
  }

  run(input: unknown, setButton: Execution['setButton'], available: Execution['available']): Promise<Result> {
    const steps = parseSteps(input);
    if (!steps) return Promise.resolve({ completed: false, frames: 0, error: 'Invalid game input sequence' });
    if (this.busy || this.manualActive || !available()) {
      return Promise.resolve({ completed: false, frames: 0, error: 'Game unavailable or input already active' });
    }

    return new Promise((resolve) => {
      this.#execution = {
        steps,
        remaining: 0,
        frames: 0,
        held: new Set(),
        setButton,
        available,
        resolve,
        deadline: performance.now() + timeout,
        timer: setTimeout(() => this.cancel('Game input timed out'), timeout),
      };
    });
  }

  #finish(error?: string) {
    const execution = this.#execution;
    if (!execution) return;
    this.#execution = undefined;
    clearTimeout(execution.timer);
    for (const button of execution.held) {
      try {
        execution.setButton(agentButtons[button], false);
      } catch {
        error ||= 'Unable to release game input';
      }
    }
    execution.resolve({ completed: !error, frames: execution.frames, ...(error ? { error } : {}) });
  }

  #beforeFrame() {
    const execution = this.#execution;
    if (!execution) return;
    if (performance.now() >= execution.deadline) {
      this.cancel('Game input timed out');
      return;
    }
    if (!execution.available()) {
      this.cancel('Game is no longer available for agent input');
      return;
    }
    if (execution.remaining) return;
    const { buttons, frames } = execution.steps.shift()!;
    const next = new Set(buttons);

    // Keep buttons common to adjacent steps held, rather than releasing and tapping again.
    for (const button of execution.held) {
      if (!next.has(button)) {
        execution.setButton(agentButtons[button], false);
        execution.held.delete(button);
      }
    }
    for (const button of next) {
      if (!execution.held.has(button)) {
        execution.held.add(button);
        execution.setButton(agentButtons[button], true);
      }
    }
    execution.remaining = frames;
  }

  tick<T>(clockFrame: () => T): T {
    if (!this.#execution) return clockFrame();
    try {
      this.#beforeFrame();
      const result = clockFrame();
      const execution = this.#execution;
      if (execution) {
        execution.frames++;
        execution.remaining--;
        if (!execution.remaining && !execution.steps.length) this.#finish();
      }
      return result;
    } catch (err) {
      this.cancel('Game input interrupted');
      throw err;
    }
  }
}
