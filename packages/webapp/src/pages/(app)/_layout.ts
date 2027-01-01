import { contentsContainer } from 'duoyun-ui/lib/styles';
import { configure } from 'src/configure';
import { isTauriMacApp, isTauriWinApp } from 'src/constants';
import { theme } from 'src/theme';

import 'src/modules/screencast';
import 'src/modules/auth-dialog';

@layout()
@adoptedStyle(contentsContainer)
@connectStore(configure)
export default class AppLayout extends GemElement {
  @template()
  #content = () => html`
    <m-titlebar
      v-if=${isTauriWinApp || isTauriMacApp}
      style=${styleMap({ background: theme.titleBarColor })}
      type=${isTauriWinApp ? 'win' : 'mac'}
    ></m-titlebar>
    <gemkit-outlet ?inert=${!!configure.authMode}></gemkit-outlet>
    <m-screencast></m-screencast>
    <m-auth-dialog></m-auth-dialog>
  `;
}
