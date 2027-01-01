import { mediaQuery } from '@mantou/gem/helper/mediaquery';
import type { DuoyunFormElement } from 'duoyun-ui/elements/form';
import { hotkeys } from 'duoyun-ui/lib/hotkeys';
import { closeAuth, openLogin, openRegister } from 'src/auth';
import { configure } from 'src/configure';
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

  #onKeyDown = hotkeys({ enter: this.#submit }, { stopPropagation: true });

  render = () => html`
    <dy-modal
      v-if=${!!configure.authMode}
      data-cy="auth-dialog"
      open
      .header=${this.#title}
      .maskClosable=${!this.#state.loading}
      .disableDefaultOKBtn=${true}
      .disableDefaultCancelBtn=${true}
      @close=${this.#close}
    >
      <p v-if=${!!this.#isUpgrade} class="description">${i18n.get('page.login.guestDescription')}</p>
      <dy-form ${this.#formRef} class="form" @change=${({ detail }: CustomEvent) => this.#state(detail)} @keydown=${this.#onKeyDown}>
        <dy-form-item name="username" required .label=${i18n.get('placeholder.username')} .value=${this.#state.username}></dy-form-item>
        <dy-form-item name="password" type="password" required .label=${i18n.get('placeholder.password')} .value=${this.#state.password}></dy-form-item>
        <dy-action-text class="switch" data-cy="auth-switch" ?disabled=${this.#state.loading} @click=${() => !this.#state.loading && (this.#register ? openLogin() : openRegister())}>
          ${i18n.get(this.#register ? 'page.login.goLogin' : 'page.login.goRegister')}
        </dy-action-text>
      </dy-form>
      <div slot="footer" class="actions">
        <dy-button color="cancel" data-cy="auth-close" ?disabled=${this.#state.loading} @click=${this.#close}>${i18n.get('global.close')}</dy-button>
        <dy-button color="normal" data-cy="submit" ?disabled=${this.#state.loading} .icon=${this.#state.loading ? icons.loading : undefined} @click=${this.#submit}>${this.#title}</dy-button>
      </div>
    </dy-modal>
  `;
}
