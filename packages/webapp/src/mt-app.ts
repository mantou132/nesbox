import { history, QueryString } from '@mantou/gem';
import { createPath } from 'duoyun-ui/elements/route';
import { Toast } from 'duoyun-ui/elements/toast';
import { polling } from 'duoyun-ui/lib/timer';
import { isNotNullish } from 'duoyun-ui/lib/types';
import { configure } from 'src/configure';
import { paramKeys, queryKeys } from 'src/constants';
import { i18n } from 'src/i18n/basic';
import { routes } from 'src/routes';
import { getAccount, getFriends, getGameIds, subscribeEvent } from 'src/services/api';
import { ensureAccount, getGames } from 'src/services/guest-api';

type MtStore = { imgUrl: string; inertNav: boolean };
export const mtAppStore = createStore<MtStore>({ imgUrl: '', inertNav: false });

const style = css`
  :scope {
    display: grid;
    grid-template:
      "nav" auto
      "page" 1fr;
    height: 100vh;
    min-height: auto;
  }
  .bg {
    position: absolute;
    inset: 0;
    object-fit: cover;
    z-index: -1;
    width: 100%;
    height: 100%;
    filter: blur(4em) brightness(0.3);
    image-rendering: pixelated;
  }
  m-mt-nav {
    grid-area: nav;
  }
`;

@customElement('mt-app-root')
@adoptedStyle(style)
@connectStore(mtAppStore)
@connectStore(configure)
export class MTAppRootElement extends GemElement {
  @effect(() => [configure.user?.playing?.id])
  #enterRoom = () => {
    const rid = configure.user?.playing?.id;
    if (rid) {
      history.replace({
        path: createPath(routes.room.pattern, { [paramKeys.ROOM_ID]: String(rid) }),
        query: new QueryString({ [queryKeys.ROOM_FROM]: history.getParams().path + history.getParams().query }),
      });
    }
  };

  #onClick = () => {
    const gamepads = navigator
      .getGamepads()
      .filter(isNotNullish)
      .filter((e) => e.connected);
    if (!gamepads.length) {
      Toast.open('warning', 'Please connect the gamepad');
    }
  };
  @effect(() => [i18n.currentLanguage])
  #refresh = () => {
    getGames();
    if (configure.user) getGameIds();
  };

  @effect(() => [configure.profile?.token])
  #session = () => {
    if (!configure.user) {
      ensureAccount().catch(() => undefined);
      return;
    }
    getGameIds();
    const cancelAccount = polling(getAccount, 7000);
    const cancelFriends = polling(getFriends, 7000);
    const subscription = subscribeEvent();
    return () => {
      cancelAccount();
      cancelFriends();
      subscription.return?.();
    };
  };

  @mounted()
  #init = () => addEventListener('click', this.#onClick);

  render = () => {
    return html`
      <img class="bg" src=${mtAppStore.imgUrl} />
      <m-mt-nav ?inert=${mtAppStore.inertNav}></m-mt-nav>
      <gemkit-outlet></gemkit-outlet>
    `;
  };
}
