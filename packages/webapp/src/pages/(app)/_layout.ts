import { contentsContainer } from 'duoyun-ui/lib/styles';
import { isTauriMacApp, isTauriWinApp } from 'src/constants';
import { i18n } from 'src/i18n/basic';
import { theme } from 'src/theme';

@layout({ meta: () => ({ description: i18n.get('global.sloganDesc') }) })
@adoptedStyle(contentsContainer)
export default class AppLayout extends GemElement {
  @template()
  #content = () => html`
    <m-titlebar
      v-if=${isTauriWinApp || isTauriMacApp}
      style=${styleMap({ background: theme.titleBarColor })}
      type=${isTauriWinApp ? 'win' : 'mac'}
    ></m-titlebar>
    <gemkit-outlet></gemkit-outlet>
  `;
}
