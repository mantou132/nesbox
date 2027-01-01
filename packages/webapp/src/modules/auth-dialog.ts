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

const style = css`
  :scope {
    display: contents;
  }
  .form,
  .description {
    width: 23em;
    max-width: 100%;
  }
  .form {
    display: flex;
    flex-direction: column;
    gap: 0.75em;
  }
  .description {
    color: ${theme.describeColor};
    line-height: 1.5;
    margin: 0 0 1em;
  }
  .switch {
    align-self: flex-start;
    margin-block: 1em 0;
  }
  .actions {
    display: flex;
    justify-content: flex-end;
    gap: 0.75em;
  }
  .tv::part(dialog) {
    width: 100%;
    height: 100%;
    max-width: 100%;
    max-height: 100%;
    min-width: 0;
    border-radius: 0;
    justify-content: center;
    padding: 2em;
  }
  .tv::part(header) {
    font-size: min(2em, 6vh);
    text-align: center;
  }
  .tv::part(body) {
    flex: 0 1 auto;
  }
  .tv .form,
  .tv .description {
    width: min(27em, 100%);
    margin-inline: auto;
  }
  .tv .actions {
    justify-content: center;
  }
  .tv-hints {
    display: flex;
    justify-content: center;
    flex-wrap: wrap;
    gap: 1em;
    color: ${theme.describeColor};
    margin-top: 1em;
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
    if (!this.#state.loading) (this.#register ? openLogin() : openRegister());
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
    if (event.composedPath().some((el) => el instanceof Element && el.matches('dy-form, dy-button, dy-action-text'))) return;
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
      .header=${this.#title}
      .maskClosable=${!this.#state.loading}
      .disableDefaultOKBtn=${true}
      .disableDefaultCancelBtn=${true}
      @close=${this.#close}
      @keydown=${this.#onModalKeyDown}
    >
      <p v-if=${!!this.#isUpgrade} class="description">${i18n.get('page.login.guestDescription')}</p>
      <dy-form ${this.#formRef} class="form" @change=${({ detail }: CustomEvent) => this.#state(detail)} @keydown=${this.#onKeyDown}>
        <dy-form-item name="username" required .label=${i18n.get('placeholder.username')} .value=${this.#state.username}></dy-form-item>
        <dy-form-item name="password" type="password" required .label=${i18n.get('placeholder.password')} .value=${this.#state.password}></dy-form-item>
        <dy-action-text class="switch" data-cy="auth-switch" ?disabled=${this.#state.loading} @click=${this.#switch}>
          ${i18n.get(this.#register ? 'page.login.goLogin' : 'page.login.goRegister')}
        </dy-action-text>
      </dy-form>
      <div v-if=${isMtApp} class="tv-hints">
        <span>A / Start · ${locale.ok}</span>
        <span>Select · ${i18n.get(this.#register ? 'page.login.goLogin' : 'page.login.goRegister')}</span>
        <span>B · ${i18n.get('global.close')}</span>
      </div>
      <div slot="footer" class="actions">
        <dy-button color="cancel" data-cy="auth-close" ?disabled=${this.#state.loading} @click=${this.#close}>${i18n.get('global.close')}</dy-button>
        <dy-button color="normal" data-cy="submit" ?disabled=${this.#state.loading} .icon=${this.#state.loading ? icons.loading : undefined} @click=${this.#submit}>${this.#title}</dy-button>
      </div>
    </dy-modal>
  `;
}
