import { githubIssue, githubUrl } from 'src/constants';
import { i18n, langNames } from 'src/i18n/basic';
import { theme } from 'src/theme';

import { buttonLink, t } from './_shared';
import { siteStyle } from './_styles';

const style = css`
  :scope {
    height: 100dvh;
    overflow: auto;
    background: ${theme.backgroundColor};
    color: ${theme.textColor};
    font:
      1rem / 1.65 system-ui,
      sans-serif;
  }

  nav,
  footer {
    width: min(90%, 75rem);
    margin: auto;
  }
  nav,
  footer,
  .brand,
  .links {
    display: flex;
    align-items: center;
    gap: 1.5rem;
  }
  nav {
    min-height: 5.5rem;
    position: relative;
    z-index: 1;
  }
  .brand {
    margin-right: auto;
    gap: 0.65rem;
    font:
      bold 1.25rem "Common Pixel",
      monospace;
  }
  .brand img {
    width: 2.75rem;
    image-rendering: pixelated;
  }
  nav dy-link,
  nav dy-active-link,
  footer dy-link {
    text-decoration: none;
    color: inherit;
  }
  nav dy-active-link:state(active) {
    color: ${theme.primaryColor};
    text-decoration: underline;
  }
  nav .button dy-button {
    height: 2.5rem;
  }
  dy-select {
    width: auto;
    padding: 0;
  }

  summary {
    cursor: pointer;
    color: inherit;
    font: inherit;
    background: ${theme.backgroundColor};
    border: 0;
    padding: 0.45rem;
  }

  details {
    display: none;
  }
  footer {
    border-top: 1px solid ${theme.borderColor};
    padding: 2.5rem 0;
    color: color-mix(in srgb, ${theme.textColor} 30%, ${theme.describeColor});
    flex-wrap: wrap;
  }
  footer span {
    margin-right: auto;
  }
  @media (max-width: 48em) {
    nav {
      gap: 0.55rem;
      min-height: 4.5rem;
    }
    .brand {
      font-size: 1rem;
      gap: 0.3rem;
    }
    .brand img {
      width: 2rem;
    }
    nav > .links {
      display: none;
    }
    details {
      display: block;
    }
    summary {
      list-style: none;
      font-size: 1.5rem;
    }
    summary::-webkit-details-marker {
      display: none;
    }
    details .links {
      position: absolute;
      right: 0;
      top: 100%;
      padding: 1.4rem;
      background: ${theme.lightBackgroundColor};
      border: 1px solid ${theme.borderColor};
      flex-direction: column;
      border-radius: ${theme.normalRound};
    }
    footer {
      gap: 1rem;
      font-size: 0.9rem;
    }
    footer span {
      width: 100%;
    }
  }
`;

@layout()
@connectStore(routeStore)
@adoptedStyle(siteStyle)
@adoptedStyle(style)
export default class WebsiteLayout extends GemElement {
  #menu = createRef<HTMLDetailsElement>();

  @effect(() => [routeStore.path])
  #closeMenu = () => {
    if (this.#menu.value) this.#menu.value.open = false;
  };

  #switchLanguage = ({ detail }: CustomEvent<string>) => i18n.setLanguage(detail);

  @template()
  #content = () => {
    const navLink = (path: string, label: string) => html`
      <dy-active-link href=${path} pattern=${path} aria-current=${routeStore.path === path ? 'page' : null}>
        ${label}
      </dy-active-link>
    `;
    const links = html`<div class="links">
      ${navLink('/platforms', t('platforms'))}
      ${navLink('/download', t('download'))}
      ${navLink('/docs', t('guide'))}
      <span data-cy="login">${buttonLink('/login', i18n.get('menu.account.login'))}</span>
    </div>`;
    return html`
      <nav>
        <dy-link class="brand" href="/"><img src="/logo-96.png" alt="" />NESBox</dy-link>
        ${links}
        <dy-select
          borderless
          aria-label=${i18n.get('settings.ui.language')}
          @change=${this.#switchLanguage}
          .value=${i18n.currentLanguage}
          .options=${Object.entries(langNames).map(([value, label]) => ({ value, label }))}
        ></dy-select>
        <details ${this.#menu}>
          <summary aria-label=${t('menu')}>☰</summary>
          ${links}
        </details>
      </nav>
      <main><gemkit-outlet .scrollContainer=${this}></gemkit-outlet></main>
      <footer>
        <span>© NESBox</span><dy-link href=${githubUrl}>GitHub</dy-link>
        <dy-link href="https://discord.com/channels/982679663677698079">Discord</dy-link>
        <dy-link href=${githubIssue}>${i18n.get('menu.link.feedback')}</dy-link>
        <dy-link href="/privacy">${t('privacy')}</dy-link>
      </footer>
    `;
  };
}
