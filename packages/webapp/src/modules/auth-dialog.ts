import { addListener } from '@mantou/gem';
import { mediaQuery } from '@mantou/gem/helper/mediaquery';
import { isMtApp } from '@nesbox/mtapp';
import type { DuoyunFormElement } from 'duoyun-ui/elements/form';
import { hotkeys } from 'duoyun-ui/lib/hotkeys';
import { locale } from 'duoyun-ui/lib/locale';
import { closeAuth, openLogin, openRegister } from 'src/auth';
import { configure } from 'src/configure';
import { globalEvents } from 'src/constants';
import { GamepadBtnIndex } from 'src/gamepad';
import { i18n } from 'src/i18n/basic';
import { icons } from 'src/icons';
import { login, register, upgradeGuest } from 'src/services/guest-api';
import { theme } from 'src/theme';
import { getCDNSrc } from 'src/utils/url';

const bgUrl = getCDNSrc(
  'https://cdn.dribbble.com/users/870476/screenshots/10244007/media/ba3b0d812068691f20b835e7381284b1.jpg',
);

const style = css`
  :scope {
    display: contents;
  }
  dy-modal::part(dialog) {
    width: min(44em, calc(100% - 2em));
    max-height: calc(100% - 2em);
    overflow: auto;
  }
  .panel {
    display: grid;
    grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
    min-height: 24em;
    color: ${theme.textColor};
    background: ${theme.backgroundColor};
    box-shadow: 0 5px 20px #0005;
  }
  .art {
    position: relative;
    box-sizing: border-box;
    min-width: 0;
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: flex-start;
    padding: 2em;
    background: ${theme.hoverBackgroundColor} url(${bgUrl}) center / cover no-repeat;
  }
  .slogan {
    margin: 0 0 0.3em;
    padding-inline: 0.2em;
    font-size: min(2.7em, 8vh);
    font-weight: bold;
    background: ${theme.backgroundColor};
    color: ${theme.highlightColor};
    border-radius: ${theme.smallRound};
  }
  .line {
    margin: 0;
    padding-inline: 0.2em 0.4em;
    line-height: 1.5;
    font-weight: 500;
    background: ${theme.backgroundColor};
    color: ${theme.highlightColor};
    border-radius: ${theme.smallRound};
  }
  .credit {
    position: absolute;
    inset: auto auto 1em 1em;
    padding-inline: 0.25em;
    background: ${theme.backgroundColor};
    color: ${theme.highlightColor};
    font-size: 0.75em;
  }
  .content {
    box-sizing: border-box;
    min-width: 0;
    display: flex;
    flex-direction: column;
    padding: 1.5em;
  }
  .header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1em;
    margin-block-end: 0.625em;
  }
  .title {
    margin: 0;
    font-size: 1.25em;
  }
  .switch {
    flex-shrink: 0;
    color: ${theme.describeColor};
    font-size: 0.875em;
  }
  .content dy-divider {
    margin-block-end: 1em;
  }
  .form {
    width: 100%;
    display: flex;
    flex-direction: column;
    gap: 1em;
  }
  dy-form.form:not([inline]) > dy-form-item {
    margin-block-end: 0;
  }
  .description {
    color: ${theme.describeColor};
    line-height: 1.5;
    margin: 0 0 1em;
  }
  .actions {
    display: flex;
    justify-content: flex-end;
    gap: 0.75em;
    margin-block-start: auto;
    padding-block-start: 1.25em;
  }
  @media (max-width: 45em) {
    dy-modal::part(dialog) {
      width: min(26em, calc(100% - 2em));
    }
    .panel {
      grid-template-columns: minmax(0, 1fr);
      min-height: 0;
    }
    .art {
      display: none;
    }
  }
  .tv::part(dialog) {
    width: 100%;
    height: 100%;
    max-width: 100%;
    max-height: 100%;
  }
  .tv .panel {
    min-height: 100%;
    grid-template-columns: minmax(0, 1fr) minmax(0, 32em);
  }
  .tv .art {
    display: flex;
    padding: 4vw;
  }
  .tv .slogan {
    font-size: min(3em, 8vh);
  }
  .tv .line {
    font-size: min(1.25em, 4vh);
  }
  .tv .content {
    padding: 2em;
  }
  .tv .title {
    font-size: min(2em, 6vh);
  }
  .tv-hints {
    display: flex;
    flex-wrap: wrap;
    gap: 1em;
    color: ${theme.describeColor};
    margin-block-start: 1em;
    font-size: 0.875em;
  }
`;

@customElement('m-auth-dialog')
@adoptedStyle(style)
@connectStore(configure)
export class MAuthDialogElement extends GemElement {
  #formRef = createRef<DuoyunFormElement>();
  #state = createState({ username: '', password: '', loading: false });

  get #register() {
    return configure.authMode === 'register';
  }

  get #isUpgrade() {
    return this.#register && configure.profile?.guest;
  }

  get #title() {
    return this.#register
      ? i18n.get(this.#isUpgrade ? 'menu.account.upgrade' : 'page.login.register')
      : i18n.get('menu.account.login');
  }

  @effect(() => [configure.authMode])
  #reset = () => this.#state({ username: '', password: '', loading: false });

  #close = () => {
    if (!this.#state.loading) closeAuth();
  };

  #submit = async () => {
    if (!configure.authMode || this.#state.loading) return;
    this.#state({ loading: true });
    try {
      if (!(await this.#formRef.value?.valid())) return;
      const { username, password } = this.#state;
      if (this.#register) {
        await (this.#isUpgrade ? upgradeGuest : register)({ username, password });
      } else {
        await login({ username, password, disableSso: mediaQuery.isPhone });
      }
      closeAuth();
    } finally {
      this.#state({ loading: false });
    }
  };

  #switch = () => {
    if (!this.#state.loading) this.#register ? openLogin() : openRegister();
  };

  // Preserve the old MT login flow: confirm moves to the next missing field.
  #advance = () => {
    if (this.#state.loading) return;
    const { username, password } = this.#state;
    const fields = this.#formRef.value?.elements;
    if (!username) {
      fields?.username?.focus();
    } else if (!password) {
      fields?.password?.focus();
    } else {
      return this.#submit();
    }
  };

  #onKeyDown = hotkeys({ enter: () => (isMtApp ? this.#advance() : this.#submit()) }, { stopPropagation: true });

  #onModalKeyDown = (event: KeyboardEvent) => {
    if (!isMtApp || event.key !== 'Enter' || event.defaultPrevented) return;
    if (event.composedPath().some((el) => el instanceof Element && el.matches('dy-form, dy-button, dy-action-text')))
      return;
    this.#onKeyDown(event);
  };

  #onTVButton = (event: CustomEvent<GamepadBtnIndex>) => {
    if (!configure.authMode) return;
    event.stopImmediatePropagation();
    switch (event.detail) {
      case GamepadBtnIndex.A:
      case GamepadBtnIndex.Start:
        this.#advance();
        break;
      case GamepadBtnIndex.Up:
        this.#formRef.value?.elements.username?.focus();
        break;
      case GamepadBtnIndex.Down:
        this.#formRef.value?.elements.password?.focus();
        break;
      case GamepadBtnIndex.Select:
        this.#switch();
        break;
      case GamepadBtnIndex.B:
      case GamepadBtnIndex.FrontLeftTop:
        this.#close();
        break;
    }
  };

  @mounted()
  #init = () => {
    if (!isMtApp) return;
    return addListener(window, globalEvents.PRESS_HOST_BUTTON_INDEX, this.#onTVButton, { capture: true });
  };

  render = () => html`
    <dy-modal
      v-if=${!!configure.authMode}
      data-cy="auth-dialog"
      class=${classMap({ tv: isMtApp })}
      open
      customize
      .maskClosable=${!this.#state.loading}
      @close=${this.#close}
      @keydown=${this.#onModalKeyDown}
    >
      <div class="panel">
        <div class="art">
          <div class="slogan">${i18n.get('global.slogan')}</div>
          <p class="line">${i18n.get('global.sloganDesc')}</p>
          <div class="credit">
            <dy-link @click=${() => open('https://dribbble.com/shots/10244007-Old-tech-devices-2')}>@Tanner Wayment</dy-link>
          </div>
        </div>
        <div class="content">
          <div class="header">
            <dy-heading lv="1" data-cy="auth-title" class="title">${this.#title}</dy-heading>
            <dy-action-text
              v-if=${!isMtApp}
              class="switch"
              data-cy="auth-switch"
              ?inert=${this.#state.loading}
              @click=${this.#switch}
            >${i18n.get(this.#register ? 'page.login.goLogin' : 'page.login.goRegister')}</dy-action-text>
          </div>
          <dy-divider></dy-divider>
          <p v-if=${!!this.#isUpgrade} class="description">${i18n.get('page.login.guestDescription')}</p>
          <dy-form ${this.#formRef} class="form" @change=${({ detail }: CustomEvent) => this.#state(detail)} @keydown=${this.#onKeyDown}>
            <dy-form-item name="username" required .label=${i18n.get('placeholder.username')} .value=${this.#state.username}></dy-form-item>
            <dy-form-item name="password" type="password" required .label=${i18n.get('placeholder.password')} .value=${this.#state.password}></dy-form-item>
          </dy-form>
          <div v-if=${isMtApp} class="tv-hints">
            <span>A / Start · ${locale.ok}</span>
            <span>Select · ${i18n.get(this.#register ? 'page.login.goLogin' : 'page.login.goRegister')}</span>
            <span>B · ${i18n.get('global.close')}</span>
          </div>
          <div class="actions">
            <dy-button color="cancel" data-cy="auth-close" ?disabled=${this.#state.loading} @click=${this.#close}>${i18n.get('global.close')}</dy-button>
            <dy-button color="normal" data-cy="submit" ?disabled=${this.#state.loading} .icon=${this.#state.loading ? icons.loading : undefined} @click=${this.#submit}>${this.#title}</dy-button>
          </div>
        </div>
      </div>
    </dy-modal>
  `;
}
