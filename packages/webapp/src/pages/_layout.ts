import { history } from '@mantou/gem';
import { mediaQuery } from '@mantou/gem/helper/mediaquery';
import { DuoyunDropAreaElement } from 'duoyun-ui/elements/drop-area';
import { theme as duoyunTheme } from 'duoyun-ui/lib/theme';
import { i18n } from 'src/i18n/basic';
import { theme } from 'src/theme';

const style = css`
  :scope {
    display: flex;
    flex-direction: column;
    height: 100dvh;
    overflow: hidden;
    color: ${theme.textColor};
    background: ${theme.backgroundColor};
  }
  dy-drop-area {
    display: flex;
    flex-direction: column;
    flex: 1;
    min-height: 0;
  }
  @media ${mediaQuery.DESKTOP} {
    :scope {
      font-size: 1.1rem;
    }
  }
  @media ${mediaQuery.WIDTHSCREEN} {
    :scope {
      font-size: 1.2rem;
    }
  }
`;

// Gemkit prerenders only the root layout for client-only app routes.
@layout({
  meta: () => ({
    description: i18n.get('global.description'),
    robots: ['/login', '/register', '/favorites', '/ramviewer', '/emulator', '/rooms'].includes(
      history.getParams().path,
    )
      ? 'noindex'
      : undefined,
  }),
})
@adoptedStyle(duoyunTheme)
@adoptedStyle(theme)
@adoptedStyle(style)
export default class RootLayout extends GemElement {
  #onDrop = async (evt: CustomEvent<File[]>) => {
    if (evt.target instanceof DuoyunDropAreaElement) {
      const { dropHandler } = await import('src/drop');
      dropHandler(evt.detail);
    }
  };

  @template()
  #content = () => html`
    <m-meta></m-meta>
    <dy-drop-area @change=${this.#onDrop}>
      <gemkit-outlet></gemkit-outlet>
    </dy-drop-area>
  `;
}
