import { githubIssue } from 'src/constants';
import { i18n } from 'src/i18n/basic';

import { pageInfo, t } from './_shared';
import { siteStyle } from './_styles';

@page(pageInfo('/privacy', 'privacy', 'privacyDesc'))
@adoptedStyle(siteStyle)
export default class PrivacyPage extends GemElement {
  @template()
  #content = () => html`
    <article>
      <h1>${t('privacy')}</h1>
      <p>${t('updated')} <time>2026-12-28</time></p>
      <p>${t('data')}</p>
      <p>${t('social')}</p>
      <p>${t('storage')}</p>
      <dy-link href=${githubIssue}>${i18n.get('menu.link.feedback')} · GitHub</dy-link>
    </article>
  `;
}
