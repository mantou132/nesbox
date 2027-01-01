import { addListener, QueryString } from '@mantou/gem';
import type { DuoyunActiveLinkElement } from 'duoyun-ui/elements/link';
import { createPath } from 'duoyun-ui/elements/route';
import { openRegister } from 'src/auth';
import { configure } from 'src/configure';
import { globalEvents, queryKeys } from 'src/constants';
import { GamepadBtnIndex } from 'src/gamepad';
import { i18n } from 'src/i18n/basic';
import { routes } from 'src/routes';
import { theme } from 'src/theme';
import { getAvatar, playHintSound } from 'src/utils/common';

const style = css`
  :scope {
    position: relative;
    display: flex;
    place-items: center;
    place-content: space-between;
    padding: calc(1.2 * ${theme.gridGutter}) calc(2 * ${theme.gridGutter});
    font-size: 0.875em;
  }
  .user {
    display: grid;
    align-items: center;
    grid-template-areas: 'avatar nickname' 'avatar account';
    gap: 0.25em 0.5em;
  }
  .avatar {
    grid-area: avatar;
  }
  .nickname {
    grid-area: nickname;
  }
  .account {
    grid-area: account;
    font-size: 0.85em;
    white-space: nowrap;
  }
  .avatar::part(avatar) {
    background: ${theme.describeColor};
  }
  .links {
    position: absolute;
    display: flex;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    gap: 2vw;
    transition: all 0.3s ${theme.timingFunction};
  }
  :scope[inert] .links {
    opacity: 0;
  }
  .link {
    padding: 0.4em 1em;
    opacity: 0.5;
    outline: none;
  }
  .link:state(active) {
    opacity: 1;
  }
  .status {
    display: flex;
    place-items: center;
    gap: 0.5em;
  }
`;

@customElement('m-mt-nav')
@adoptedStyle(style)
@connectStore(configure)
export class MMtNavElement extends GemElement {
  @boolattribute inert: boolean;

  get #links() {
    return [
      { path: createPath(routes.games.pattern), text: i18n.get('page.favorites.title') },
      {
        path: createPath(routes.games.pattern),
        query: new QueryString({ [queryKeys.RECENT_GAMES]: '1' }).toString(),
        text: i18n.get('page.games.recent'),
      },
      { path: createPath(routes.rooms.pattern), text: i18n.get('page.rooms.title') },
    ];
  }

  #onPressButtonIndex = ({ detail }: CustomEvent<GamepadBtnIndex>) => {
    if (this.inert || configure.authMode) return;
    const links = [...(this.querySelectorAll<DuoyunActiveLinkElement>('dy-active-link') || [])];
    const index = links.findIndex((e) => e.active);
    switch (detail) {
      case GamepadBtnIndex.FrontRightTop:
        if (configure.profile?.guest || !configure.profile) {
          playHintSound();
          openRegister();
        }
        break;
      case GamepadBtnIndex.FrontLeftBottom:
        playHintSound();
        links[(index - 1 + links.length) % links.length].click();
        break;
      case GamepadBtnIndex.FrontRightBottom:
        playHintSound();
        links[(index + 1 + links.length) % links.length].click();
        break;
    }
  };

  @mounted()
  #init = () => addListener(window, globalEvents.PRESS_HOST_BUTTON_INDEX, this.#onPressButtonIndex);

  render = () => {
    return html`
      <div class="user">
        <dy-avatar class="avatar" src=${getAvatar(configure.user?.username)}></dy-avatar>
        <span class="nickname">${configure.user?.nickname}</span>
        <dy-action-text v-if=${!configure.profile || !!configure.profile.guest} class="account" data-cy="tv-account" @click=${openRegister}>
          ${i18n.get('menu.account.upgrade')} (R1)
        </dy-action-text>
      </div>
      <div class="links">
        ${this.#links.map(
          ({ path, text, query = '' }) =>
            html`<dy-active-link class="link" .path=${path} .query=${query} .docTitle=${text}>${text}</dy-active-link>`,
        )}
      </div>
      <div class="status">
        <nesbox-net class="net"></nesbox-net>
        <nesbox-battery class="battery"></nesbox-battery>
        <nesbox-time class="time"></nesbox-time>
      </div>
    `;
  };
}
