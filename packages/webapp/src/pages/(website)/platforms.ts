import { i18n } from 'src/i18n/basic';

import { pageInfo, playerOptions, t } from './_shared';
import { siteStyle } from './_styles';

const style = css`
  .examples {
    display: flex;
    flex-wrap: wrap;
    gap: 0.6rem 1.5rem;
  }
  .examples dy-link {
    display: inline-block;
  }
  p {
    margin-bottom: 0.85rem;
  }
`;

// Player limits belong to a specific edition, even when the titles match.
const nesEditions = {
  zh: [
    [27, '坦克大战', 2],
    [179, '坦克大战（4 人版）', 4],
    [26, '热血格斗传说', 4],
  ],
  en: [
    [51, 'Battle City', 2],
    [53, 'Bubble Bobble', 2],
    [104, 'Monopoly', 4],
  ],
  ja: [
    [50, 'バトルシティー', 2],
    [54, 'バブルボブル', 2],
    [102, 'モノポリー', 4],
  ],
} as const;

function getExamples(lang: string) {
  const nes = lang === 'en' || lang === 'ja' ? nesEditions[lang] : nesEditions.zh;
  return [
    { title: t('nes'), desc: t('nesDesc'), games: nes },
    {
      title: t('arcade'),
      desc: t('arcadeDesc'),
      games: [
        [183, '拳皇 97 风云再起 Plus', 2],
        [190, '雷电 2', 2],
      ],
    },
    { title: 'Flash', desc: t('flashDesc'), games: [[191, '2048', 1]] },
    { title: 'WASM-4', desc: t('wasmDesc'), games: [[182, '忍者与骑士', 1]] },
    {
      title: t('indie'),
      desc: t('indieDesc'),
      games: [
        [181, '五子棋 - MT', 2],
        [180, '俄罗斯方块 - MT', 2],
      ],
    },
  ] as const;
}

@page(pageInfo('/platforms', 'platformTitle', 'platformDesc'))
@adoptedStyle(siteStyle)
@adoptedStyle(style)
export default class PlatformsPage extends GemElement {
  @template()
  #content = () => html`
    <article>
      <h1>${t('platformTitle')}</h1>
      <p>${t('platformDesc')}</p>
      <h2>${t('choose')}</h2>
      <p>${t('versions')}</p>
      <div class="actions">
        ${playerOptions.map(({ key, href }) => html`<dy-link href=${href}>${t(key)}</dy-link>`)}
      </div>
      <h2>${t('examples')}</h2>
      <p>${t('catalogNote')}</p>
      ${getExamples(i18n.currentLanguage).map(
        ({ title, desc, games }) => html`
          <h3>${title}</h3>
          <p>${desc}</p>
          <div class="examples">
            ${games.map(([id, name, count]) => html`<dy-link href=${`/game/${id}`}>${name} · ${count}P</dy-link>`)}
          </div>
        `,
      )}
      <h2>${t('first')}</h2>
      <p>${t('guideDesc')}</p>
      <div class="actions">
        <dy-link href="/docs#first">${t('host')}</dy-link>
        <dy-link href="/docs#join">${t('join')}</dy-link>
        <dy-link href="/games">${i18n.get('page.games.title')}</dy-link>
      </div>
    </article>
  `;
}
