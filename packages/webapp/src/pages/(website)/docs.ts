import { githubUrl } from 'src/constants';
import { i18n } from 'src/i18n/basic';
import { getHelpTopics } from 'src/i18n/help';

import { pageInfo, play, preview, t } from './_shared';
import { siteStyle } from './_styles';

const controls = [
  ['pad', 'keys'],
  ['local', 'files'],
  ['save', 'progress'],
] as const;

@page(pageInfo('/docs', 'guideTitle', 'guideDesc'))
@adoptedStyle(siteStyle)
export default class DocsPage extends GemElement {
  @effect(() => [i18n.currentLanguage])
  #followHash = () => {
    const scroll = () => {
      const id = location.hash.slice(1);
      if (id) (this.shadowRoot || this).querySelector(`#${CSS.escape(id)}`)?.scrollIntoView();
    };
    scroll();
    window.addEventListener('hashchange', scroll);
    return () => window.removeEventListener('hashchange', scroll);
  };

  @template()
  #content = () => html`
    <article>
      <h1>${t('guideTitle')}</h1>
      <p>${t('guideDesc')}</p>
      <div class="actions">
        ${(['first', 'join', 'controls', 'faq', 'dev'] as const).map((key) => html`<dy-link href=${`#${key}`}>${t(key)}</dy-link>`)}
      </div>
      <h2 id="first">${t('first')}</h2>
      <h3>${t('pick')}</h3>
      <p>${t('pickDesc')} <dy-link href="/platforms">${t('platformTitle')}</dy-link></p>
      <h3>${t('host')}</h3>
      <p>${t('hostDesc')}</p>
      <h3>${t('invite')}</h3>
      <p>${t('inviteDesc')} ${t('friends')}</p>
      ${preview()}
      <h2 id="join">${t('join')}</h2>
      <p>${t('guest')}</p>
      ${play()}
      <h2 id="controls">${t('controls')}</h2>
      ${controls.map(
        ([key, desc]) =>
          html`<h3 id=${key}>${t(key)}</h3>
            <p>${t(desc)}</p>`,
      )}
      <h2 id="faq">${t('faq')}</h2>
      ${getHelpTopics().map(
        ({ key, question, answer }) => html`
          <h3 id=${key}><dy-link href=${`#${key}`}>${question}</dy-link></h3>
          <p>${answer}</p>
        `,
      )}
      <dy-link href="/download">${t('download')}</dy-link>
      <h2 id="dev">${t('dev')}</h2>
      <div class="actions">
        <dy-link href=${`${githubUrl}/blob/dev/DEVELOP_GAME.md`}>${t('develop')}</dy-link>
        <dy-link href=${`${githubUrl}/blob/dev/PUBLISH_GAME${i18n.currentLanguage.startsWith('zh') ? '.zh-CN' : ''}.md`}>${t('publish')}</dy-link>
        <dy-link href=${`${githubUrl}/blob/dev/CONTRIBUTING.md`}>${t('contribute')}</dy-link>
      </div>
    </article>
  `;
}
