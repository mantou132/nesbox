import { DuoyunActiveLinkElement } from 'duoyun-ui/elements/link';

@customElement('nesbox-nav-link')
@connectStore(routeStore)
export class NesboxNavLinkElement extends DuoyunActiveLinkElement {
  @state match: boolean;

  @effect(() => [routeStore.path])
  #update = () => (this.match = this.active);
}
