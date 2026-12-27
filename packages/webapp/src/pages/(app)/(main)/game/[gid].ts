import { contentsContainer } from 'duoyun-ui/lib/styles';
import { routes } from 'src/routes';

import type { Params } from './[gid].$types';

import 'src/views/game';

@page<Params>({ title: routes.game.pageTitle })
@adoptedStyle(contentsContainer)
export default class GamePage extends GemElement {
  @property params?: Params;

  @template()
  #content = () => html`<p-game .gameId=${Number(this.params?.gid)}></p-game>`;
}
