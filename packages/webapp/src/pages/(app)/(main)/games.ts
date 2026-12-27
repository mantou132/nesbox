import { isMtApp } from '@nesbox/mtapp';
import { contentsContainer } from 'duoyun-ui/lib/styles';
import { routes } from 'src/routes';

@page({
  title: routes.games.pageTitle,
  load: async () => {
    await (isMtApp ? import('src/views/mt-games') : import('src/views/games'));
  },
})
@adoptedStyle(contentsContainer)
export default class GamesPage extends GemElement {
  @template()
  #content = () => (isMtApp ? html`<p-mt-games></p-mt-games>` : html`<p-games></p-games>`);
}
