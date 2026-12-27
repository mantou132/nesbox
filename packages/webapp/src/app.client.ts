import { connect, history } from '@mantou/gem';
import { isMtApp, mtApp } from '@nesbox/mtapp';
import { Loadbar } from 'duoyun-ui/elements/page-loadbar';
import { createPath } from 'duoyun-ui/elements/route';
import { initApp } from 'duoyun-ui/helper/webapp';
import { isInputElement } from 'duoyun-ui/lib/element';
import { gotoRedirectUri, isExpiredProfile, logout } from 'src/auth';
import { configure } from 'src/configure';
import { COMMAND, globalEvents, isApp, isTauriMacApp, isTauriWinApp, RELEASE } from 'src/constants';
import { GamepadBtnIndex, listenerGamepad, startKeyboardSimulation } from 'src/gamepad';
import { logger } from 'src/logger';
import { routes } from 'src/routes';
import { matchRoute } from 'src/utils/common';

import 'duoyun-ui/helper/error';
import 'src/drop';

connect(navigationStore, () => (navigationStore.pending ? Loadbar.start() : Loadbar.end()));

listenerGamepad();

logger.info('MODE\t', import.meta.env.MODE);
logger.info('RELEASE\t', RELEASE);
logger.info('COMMAND\t', COMMAND);

// Fixed chrome viewport
Object.assign((navigator as any).virtualKeyboard || {}, { overlaysContent: true });

if (isMtApp) {
  startKeyboardSimulation();
  mtApp.setOrientation('landscape').catch(() => 0);
  mtApp.setStatusBarStyle('none').catch(() => 0);
}

if (isTauriWinApp || isTauriMacApp) {
  import('src/elements/titlebar');
}

// PWA 从 manifest 直接启动 /games，独立窗口也可以访问官网。
if ((isMtApp || window.__TAURI__) && matchRoute(routes.home)) {
  // 首次路由提交后再离开预渲染首页，避免复用首页模板。
  const disconnect = connect(routeStore, () => {
    disconnect();
    history.replace({ path: createPath(routes.games) });
    checkLogin();
  });
} else {
  checkLogin();
}

function checkLogin() {
  if ([routes.login, routes.register].some(matchRoute)) {
    if (configure.profile && !isExpiredProfile(configure.profile)) {
      gotoRedirectUri();
    }
  } else if (
    [routes.favorites, routes.room, ...(isApp ? [routes.games, routes.rooms, routes.game] : [])].some(matchRoute) &&
    (!configure.profile || isExpiredProfile(configure.profile))
  ) {
    logout();
  }
}

addEventListener(globalEvents.PRESS_HOST_BUTTON_INDEX, ({ timeStamp, detail }) => {
  if (detail === GamepadBtnIndex.FrontLeftTop) {
    addEventListener(
      globalEvents.RELEASE_HOST_BUTTON_INDEX,
      (evt) => {
        if (evt.timeStamp - timeStamp > 3000) {
          close();
        }
      },
      { once: true },
    );
  }
});

// https://github.com/tauri-apps/tauri/issues/2626#issuecomment-1151090395
addEventListener(
  'keydown',
  (event) => {
    if (isTauriMacApp && event.key !== 'Tab') {
      const ele = event.composedPath()[0];
      if (!ele || !isInputElement(ele as HTMLElement) || event.key === 'Escape') {
        // not system shortcut
        if (!(event.key === 'w' && (event.ctrlKey || event.metaKey))) {
          event.preventDefault();
        }
      }
    }
  },
  { capture: true },
);

addEventListener('contextmenu', (evt) => {
  const ele = evt.composedPath()[0];
  if (isApp && !isInputElement(ele as HTMLElement)) {
    evt.preventDefault();
  }
});

addEventListener('load', () => {
  logger.info('Loaded!');
});

initApp({
  serviceWorkerScript: COMMAND === 'build' ? '/sw.js' : '',
  initWindowSize: [1024, 640],
});
