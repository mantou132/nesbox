import { i18n } from 'src/i18n/basic';
import notfound from 'src/images/notfound.svg?raw';
import { routes } from 'src/routes';

@page({ title: routes.notfound.pageTitle })
export default class NotfoundPage extends GemElement {
  render = () => {
    return html`
      <dy-result
        style="height: 60vh"
        .illustrator=${notfound}
        .header=${i18n.get('page.notFound.title')}
        .description=${i18n.get(
          'page.notFound.detail',
          (text) => html`<dy-link .route=${routes.home}>${text}</dy-link>`,
        )}
      >
      </dy-result>
    `;
  };
}
