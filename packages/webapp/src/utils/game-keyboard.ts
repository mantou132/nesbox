import { closestElement, isInputElement } from 'duoyun-ui/lib/element';
import { configure } from 'src/configure';

export function blocksGameKeyboard(host: HTMLElement, event: Event) {
  const target = event.composedPath()[0];
  return !!(
    configure.friendListState ||
    configure.settingsState ||
    configure.authMode ||
    configure.searchState ||
    closestElement(host, '[inert]') ||
    (target instanceof HTMLElement && isInputElement(target))
  );
}

export function listenGameKeyboard(host: HTMLElement, press: (event: KeyboardEvent) => (() => void) | undefined) {
  const controller = new AbortController();
  const { signal } = controller;
  const held = new Map<string, () => void>();
  const releaseAll = () => {
    held.forEach((release) => release());
    held.clear();
  };

  window.addEventListener(
    'keydown',
    (event) => {
      if (event.repeat || event.isComposing || blocksGameKeyboard(host, event)) return;
      const release = press(event);
      if (release) held.set(event.code || event.key, release);
    },
    { signal },
  );
  // Capture releases even when the newly focused control stops propagation.
  window.addEventListener(
    'keyup',
    (event) => {
      const key = event.code || event.key;
      held.get(key)?.();
      held.delete(key);
    },
    { capture: true, signal },
  );
  window.addEventListener(
    'focusin',
    (event) => {
      if (held.size && blocksGameKeyboard(host, event)) releaseAll();
    },
    { capture: true, signal },
  );
  window.addEventListener('blur', releaseAll, { signal });
  return () => {
    controller.abort();
    releaseAll();
  };
}
