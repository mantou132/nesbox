import { addListener, history, QueryString } from '@mantou/gem';
import { createPath, matchPath } from '@mantou/gem/elements/route';
import { mediaQuery } from '@mantou/gem/helper/mediaquery';
import { hotkeys } from 'duoyun-ui/lib/hotkeys';
import { openRegister } from 'src/auth';
import {
  configure,
  getShortcut,
  SearchCommand,
  setSearchCommand,
  toggleFriendListState,
  toggleSearchState,
  toggleSettingsState,
} from 'src/configure';
import { paramKeys, queryKeys, viewTransitionName } from 'src/constants';
import { ScFriendStatus } from 'src/generated/graphql';
import { i18n } from 'src/i18n/basic';
import { routes } from 'src/routes';
import { enterPubRoom, getAccount, getFriends, getGameIds, subscribeEvent } from 'src/services/api';
import { ensureAccount, getGames, renewGuest } from 'src/services/guest-api';
import { clearLobbyMessage, friendStore, toggleFriendChatState } from 'src/store';
import { theme } from 'src/theme';
import { changeQuery } from 'src/utils/common';

const style = css`
  :scope {
    display: contents;
  }
  .app {
    position: relative;
    height: 0;
    flex-grow: 1;
    display: flex;
    flex-direction: column;
    background-color: ${theme.backgroundColor};
    transition: all 0.3s ${theme.timingEasingFunction};
    transform-origin: left center;
  }
  .app.out {
    transform: translateX(80vw) scale(0.9);
    border-radius: 0.5em;
    overflow: hidden;
  }
  .content {
    position: relative;
    height: 0;
    flex-grow: 1;
    display: block;
    overflow-y: auto;
    scrollbar-width: none;
    view-transition-name: ${viewTransitionName.MAIN};
    outline: none;
  }
  .content::-webkit-scrollbar {
    width: 0;
  }
`;

@customElement('app-root')
@connectStore(configure)
@adoptedStyle(style)
@connectStore(history.store)
export class AppRootElement extends GemElement {
  contentRef = createRef<HTMLDivElement>();

  get #joinRoom() {
    const roomId = Number(history.getParams().query.get(queryKeys.JOIN_ROOM));
    return Number.isSafeInteger(roomId) && roomId > 0 ? roomId : 0;
  }

  #openUnReadMessage = () => {
    if (configure.profile?.guest) return openRegister();
    const hasUnreadMsgUserId = friendStore.friendIds?.find((id) => friendStore.friends[id]?.unreadMessageCount);
    if (hasUnreadMsgUserId) {
      toggleFriendChatState(hasUnreadMsgUserId);
    } else if (
      (friendStore.friendIds?.some((id) => friendStore.friends[id]?.status === ScFriendStatus.Pending) ||
        friendStore.inviteIds?.length) &&
      !configure.friendListState
    ) {
      toggleFriendListState();
    } else {
      toggleFriendChatState(friendStore.recentFriendChat);
    }
  };

  #globalShortcut = (evt: KeyboardEvent) => {
    if (configure.authMode) return;
    hotkeys({
      [getShortcut('OPEN_SEARCH')]: toggleSearchState,
      [getShortcut('OPEN_HELP')]: () => setSearchCommand(SearchCommand.HELP),
      [getShortcut('OPEN_SETTINGS')]: () => {
        if (friendStore.friendChatState) {
          toggleFriendChatState();
        } else {
          toggleSettingsState();
        }
      },
      [getShortcut('QUICK_REPLY')]: this.#openUnReadMessage,
    })(evt);
  };

  #stopPropagation = (e: DragEvent) => e.stopPropagation();

  @effect((i) => [i.#joinRoom])
  #joinSharedRoom = () => {
    const roomId = this.#joinRoom;
    if (!roomId) return;
    const { path } = history.getParams();
    // Consume a completed join attempt once, preserving other URL parameters.
    enterPubRoom(roomId).finally(() => {
      if (history.getParams().path === path && this.#joinRoom === roomId) {
        changeQuery(queryKeys.JOIN_ROOM, undefined);
      }
    });
  };

  @effect((i) => [configure.user?.playing?.id, i.#joinRoom])
  #enterRoom = () => {
    const rid = configure.user?.playing?.id;
    if (rid && !this.#joinRoom) {
      const path = createPath(routes.room.pattern, { [paramKeys.ROOM_ID]: String(rid) });
      const from = history.getParams().path;
      if (from !== path) {
        history.replace({ path, query: new QueryString({ [queryKeys.ROOM_FROM]: from }) });
      }

      this.addEventListener('dragover', this.#stopPropagation);
      return () => this.removeEventListener('dragover', this.#stopPropagation);
    }
  };

  // 房间模块加载失败时也能在离开房间后返回来源页。
  @effect(() => [configure.user?.id, configure.user?.playing?.id, history.getParams().path])
  #exitRoom = () => {
    const { path, query } = history.getParams();
    if (!configure.user || configure.user.playing || !matchPath(routes.room.pattern, path)) return;

    const from = query.get(queryKeys.ROOM_FROM) || '';
    const canReturn = [routes.favorites, routes.rooms, routes.game].some((route) => matchPath(route.pattern, from));
    history.replace({ path: canReturn ? from : createPath(routes.games.pattern) });
  };

  @mounted()
  #init = () => {
    const renew = () => {
      if (!document.hidden) renewGuest().catch(() => undefined);
    };
    renew();
    const interval = setInterval(renew, 60 * 60 * 1000);
    const offVisibility = addListener(document, 'visibilitychange', renew);
    const offKeydown = addListener(document, 'keydown', this.#globalShortcut);
    return () => {
      clearInterval(interval);
      offVisibility();
      offKeydown();
    };
  };

  @effect(() => [i18n.currentLanguage])
  #resetPosition = (_: any, prev: any) => {
    this.contentRef.value?.scrollTo(0, 0);
    clearLobbyMessage();
    getGames();
    if (prev && configure.user) {
      getGameIds();
    }
  };

  @effect(() => [configure.profile?.token])
  #refresh = () => {
    if (configure.user) {
      getGameIds();
      getAccount();
      getFriends();
      const subscription = subscribeEvent();
      return () => subscription.return?.();
    }
    ensureAccount().catch(() => undefined);
  };

  render = () => {
    return html`
      <m-side-nav v-if=${mediaQuery.isPhone} ?open=${configure.sideNavState}></m-side-nav>
      <div class=${classMap({ app: true, out: !!configure.sideNavState })}>
        <m-nav></m-nav>
        <div ${this.contentRef} tabindex="-1" class="content" ?inert=${configure.sideNavState} >
          <main style="display: contents">
            <gemkit-outlet
              .scrollContainer=${() => this.contentRef.value}
              ?transition=${!!configure.user?.settings.ui.viewTransition && !mediaQuery.isPhone}
            ></gemkit-outlet>
            <div style="height: 3em"></div>
          </main>
        </div>
      </div>

      <m-chat></m-chat>

      <dy-drawer
        @close=${toggleFriendListState}
        .customize=${true}
        .open=${!!configure.friendListState}
        .bodySlot=${html`<m-friend-list style=${styleMap({ width: '15em' })}></m-friend-list>`}
      >
      </dy-drawer>

      <dy-modal
        .header=${i18n.get('settings.title')}
        .disableDefaultOKBtn=${true}
        .cancelText=${i18n.get('global.close')}
        .open=${!!configure.settingsState}
        @close=${toggleSettingsState}
      >
        <m-settings></m-settings>
      </dy-modal>

      <dy-modal
        @close=${toggleSearchState}
        .customize=${true}
        .maskClosable=${true}
        .open=${!!configure.searchState}
        .bodySlot=${html`<m-search></m-search>`}
      >
      </dy-modal>

    `;
  };
}
