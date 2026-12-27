import { isMtApp } from '@nesbox/mtapp';
import { contentsContainer } from 'duoyun-ui/lib/styles';
import { routes } from 'src/routes';

@page({
  title: routes.rooms.pageTitle,
  load: async () => {
    await (isMtApp ? import('src/views/mt-rooms') : import('src/views/rooms'));
  },
})
@adoptedStyle(contentsContainer)
export default class RoomsPage extends GemElement {
  @template()
  #content = () => (isMtApp ? html`<p-mt-rooms></p-mt-rooms>` : html`<p-rooms></p-rooms>`);
}
