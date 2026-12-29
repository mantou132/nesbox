import type { TemplateResult } from '@mantou/gem';
import { queryKeys } from 'src/constants';
import { i18n } from 'src/i18n/basic';
import { homepageI18n, type LocaleKey } from 'src/i18n/homepage';
import { canonicalOrigin } from 'src/utils/url';

import { localizePath } from '$gemkit/i18n';

export const t = (key: LocaleKey) => homepageI18n.get(key);

export function pageInfo(path: string, titleKey: LocaleKey, descriptionKey?: LocaleKey) {
  const title = () => (path === '/' ? `NESBox · ${t(titleKey)}` : `${t(titleKey)} · NESBox`);
  return {
    title,
    meta: () => {
      const description = descriptionKey ? t(descriptionKey) : i18n.get('global.description');
      return {
        robots: 'max-image-preview:large',
        description,
        'og:type': 'website',
        'og:site_name': 'NESBox',
        'og:title': title(),
        'og:description': description,
        'og:url': canonicalOrigin + localizePath(i18n.currentLanguage, path),
        'og:image': `${canonicalOrigin}/website/${i18n.currentLanguage}.webp`,
        'og:image:alt': t('preview'),
      };
    },
  };
}

export const playerOptions = [
  { key: 'two', href: `/games?${queryKeys.GAME_PLAYER}=2` },
  { key: 'four', href: `/games?${queryKeys.GAME_PLAYER}=4` },
  { key: 'solo', href: `/games?${queryKeys.GAME_PLAYER}=1` },
] as const;

export const preview = () => {
  const src = `/website/${i18n.currentLanguage}.webp`;
  return html`<a class="preview" href=${src} target="_blank" rel="noopener"
    ><img width="1200" height="801" src=${src} alt=${t('preview')}
  /></a>`;
};

// Keep one keyboard stop and one accessible name. The link handles navigation.
export function buttonLink(href: string, label: string, icon?: TemplateResult, color = 'cancel') {
  return html`
    <dy-link href=${href} class="button" role="link" aria-label=${label}>
      <dy-button inert color=${color}>${icon}${label}</dy-button>
    </dy-link>
  `;
}

export const play = () =>
  buttonLink(
    '/games',
    t('play'),
    html`
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
        <path d="M2 0h3v2h3v2h3v2h3v4h-3v2H8v2H5v2H2z" />
      </svg>
    `,
    'normal',
  );
