import { isMtApp } from '@nesbox/mtapp';
import { contentsContainer } from 'duoyun-ui/lib/styles';
import { routes } from 'src/routes';

import type { Params } from './[rid].$types';

@page<Params>({
  title: routes.room.pageTitle,
  load: async () => {
    await (isMtApp ? import('src/views/mt-room') : import('src/views/room'));
  },
})
@adoptedStyle(contentsContainer)
export default class RoomPage extends GemElement {
  @property params?: Params;

  @template()
  #content = () => {
    const id = this.params?.rid;
    return isMtApp ? html`<p-mt-room id=${id}></p-mt-room>` : html`<p-room id=${id}></p-room>`;
  };
}
