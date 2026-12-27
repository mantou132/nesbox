import { i18n } from 'src/i18n/basic';
import { icons } from 'src/icons';
import { routes } from 'src/routes';
import { getGameIds } from 'src/services/api';
import { store } from 'src/store';
import { theme } from 'src/theme';

const style = css`
  :scope {
    display: block;
    min-height: 100vh;
    padding-inline: ${theme.gridGutter};
    padding-block-start: ${theme.gridGutter};
  }
`;

@page({ title: routes.favorites.pageTitle })
@adoptedStyle(style)
@connectStore(store)
export default class FavoritesPage extends GemElement {
  @mounted()
  #init = getGameIds;

  render = () => {
    return html`
      ${
        store.favoriteIds?.length === 0
          ? html`
            <dy-result
              style="height: 60vh"
              .illustrator=${icons.empty}
              .header=${i18n.get('global.noData')}
            ></dy-result>
          `
          : html`<m-game-list .favorite=${true}></m-game-list>`
      }
    `;
  };
}
