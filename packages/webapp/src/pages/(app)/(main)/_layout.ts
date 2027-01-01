import { isMtApp } from '@nesbox/mtapp';
import { contentsContainer } from 'duoyun-ui/lib/styles';
import { ensureAccount } from 'src/services/guest-api';

@layout({
  load: async () => {
    await ensureAccount().catch(() => undefined);
    await (isMtApp ? import('src/mt-app') : import('src/app-root'));
  },
})
@adoptedStyle(contentsContainer)
export default class MainLayout extends GemElement {
  @template()
  #content = () => (isMtApp ? html`<mt-app-root></mt-app-root>` : html`<app-root></app-root>`);
}
