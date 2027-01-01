import { addListener } from '@mantou/gem';
import { isMtApp } from '@nesbox/mtapp';
import { contentsContainer } from 'duoyun-ui/lib/styles';
import { configure } from 'src/configure';
import { ensureAccount, renewGuest } from 'src/services/guest-api';

@layout({
  load: async () => {
    await (isMtApp ? import('src/mt-app') : import('src/app-root'));
  },
})
@adoptedStyle(contentsContainer)
@connectStore(configure)
export default class MainLayout extends GemElement {
  // Both desktop and MT use the same account lifecycle. Browsing the catalog
  // does not wait for account creation; room and favorite actions await it.
  @effect(() => [configure.profile?.token, configure.user?.id])
  #session = () => {
    ensureAccount().catch(() => undefined);
  };

  @mounted()
  #renew = () => {
    const renew = () => {
      if (!document.hidden) renewGuest().catch(() => undefined);
    };
    renew();
    const interval = setInterval(renew, 60 * 60 * 1000);
    const offVisibility = addListener(document, 'visibilitychange', renew);
    return () => {
      clearInterval(interval);
      offVisibility();
    };
  };

  @template()
  #content = () => (isMtApp ? html`<mt-app-root></mt-app-root>` : html`<app-root></app-root>`);
}
