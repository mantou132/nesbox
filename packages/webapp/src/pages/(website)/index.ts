import { i18n } from 'src/i18n/basic';
import { theme } from 'src/theme';

import { buttonLink, pageInfo, play, playerOptions, preview, t } from './_shared';
import { siteStyle } from './_styles';

const style = css`
  h1 {
    white-space: pre-line;
  }
  .banner {
    background:
      url("/website/sky.svg") center bottom / auto 100% repeat-x,
      linear-gradient(${theme.backgroundColor} 32%, ${theme.lightBackgroundColor} 100%);
    background-blend-mode: luminosity;
  }
  .hero {
    display: grid;
    grid-template-columns: 4fr 5fr;
    align-items: center;
    gap: 4%;
    padding: clamp(3rem, 5.6vw, 6rem) 0;
  }
  .hero p {
    font-size: 1.2rem;
    max-width: 23em;
    margin: 1.5rem 0 2rem;
    text-wrap: pretty;
  }
  .screen {
    position: relative;
    isolation: isolate;
  }
  .screen::before {
    content: "";
    position: absolute;
    inset: -10% -5%;
    opacity: 0.35;
    background: radial-gradient(${theme.primaryColor}, transparent 70%);
    z-index: -1;
  }
  .screen img {
    display: block;
    width: 100%;
    height: auto;
    border: 0.55rem solid ${theme.borderColor};
    border-radius: ${theme.normalRound};
    box-shadow:
      0 6px ${theme.titleBarColor},
      0 0 0 2px ${theme.describeColor};
  }
  section {
    border-top: 1px solid ${theme.borderColor};
    padding: 3.5rem 0;
  }
  section .actions {
    margin-top: 1.5rem;
  }
  .answer {
    max-width: 48rem;
  }
  .answer h3 {
    margin-top: 2rem;
  }
  .guide {
    color: inherit;
    text-decoration: none;
  }
  .heading {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 0.75rem;
  }
  ol,
  .more {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 5%;
    list-style: none;
    padding: 0;
    margin: 2.75rem 0 0;
  }
  li {
    position: relative;
  }
  ol > li:not(:last-child)::after {
    content: "›";
    position: absolute;
    right: -5%;
    top: 0;
    color: ${theme.describeColor};
    font-size: 2rem;
  }
  li svg {
    display: block;
    width: 4.5rem;
    margin-bottom: 1.25rem;
  }
  b {
    color: ${theme.primaryColor};
    font:
      1rem "Common Pixel",
      monospace;
    margin-right: 0.75rem;
  }
  @media (max-width: 58em) {
    .hero,
    ol,
    .more {
      grid-template-columns: 1fr;
      gap: 2rem;
    }
    .hero {
      max-width: 40rem;
      padding: 2rem 0 3rem;
    }
    .hero p {
      font-size: 1.05rem;
      margin: 1rem 0 1.5rem;
    }
    section {
      padding: 2rem 0;
    }
    h1 {
      font-size: clamp(1.8rem, 9vw, 3rem);
    }
    ol > li:not(:last-child)::after {
      display: none;
    }
    li svg {
      float: left;
      margin: 0 1rem 2rem 0;
      width: 3.25rem;
    }
    .wrap li p,
    .more p {
      margin-bottom: 0;
    }
    .hero .actions {
      gap: 0.7rem;
    }
    .button {
      font-size: 0.94rem;
      flex: auto;
    }
  }
`;

const sprites = [
  html`<svg viewBox="0 0 36 26" aria-hidden="true">
    <path fill="#747fcd" d="M8 1h23v3h3v17H8z" />
    <path fill="#acbaff" d="M3 5h24v2h2v18H1V7h2z" />
    <path fill="#343c70" d="M5 6h19v12H5zM6 21h18v4H6z" />
    <path fill="#ffcf63" d="M13 7h3v3h4v3h-3v3h-5v-3H9v-3h4z" />
  </svg>`,
  html`<svg viewBox="0 0 36 26" aria-hidden="true">
    <path fill="#64e7bc" d="M2 1h32v20H2zM15 21h6v3h5v2H10v-2h5z" />
    <path fill="#225063" d="M5 4h26v14H5z" />
    <path fill="#ffdf74" d="M16 6h4v3h4v4h-4v3h-4v-3h-4V9h4z" />
  </svg>`,
  html`<svg viewBox="0 0 36 26" aria-hidden="true">
    <path fill="#fc9a83" d="M2 5h32v19H2z" />
    <path fill="#ffcf68" d="M2 5h32v3h-4v3h-4v3h-4v3h-8v-3h-4v-3H6V8H2z" />
    <path fill="#fff3ce" d="M11 3h5v2h4V3h5v2h2v5h-3v3h-3v3h-6v-3h-3v-3H9V5h2z" />
  </svg>`,
];

@page(pageInfo('/', 'homeTitle'))
@adoptedStyle(siteStyle)
@adoptedStyle(style)
export default class HomepagePage extends GemElement {
  @template()
  #content = () => html`
    <div class="banner">
      <div class="wrap hero" itemscope itemtype="https://schema.org/WebApplication">
        <meta itemprop="name" content="NESBox" />
        <meta itemprop="applicationCategory" content="GameApplication" />
        <div>
          <h1>${t('headline')}</h1>
          <p itemprop="description">${i18n.get('global.description')}</p>
          <div class="actions">
            ${play()}
            ${buttonLink(
              '/download',
              t('download'),
              html`<svg
                width="20"
                height="20"
                viewBox="0 0 20 20"
                aria-hidden="true"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
              >
                <path d="M10 1v12m-5-5 5 5 5-5M2 14v4h16v-4" /></svg>`,
            )}
          </div>
        </div>
        <div class="screen">${preview()}</div>
      </div>
    </div>
    <section>
      <div class="wrap">
        <div class="heading">
          <h2>${t('choose')}</h2>
          <dy-link href="/platforms">${t('platformTitle')}</dy-link>
        </div>
        <div class="more">
          ${playerOptions.map(
            ({ href, key }) => html`
              <div>
                <h3><dy-link href=${href}>${t(key)}</dy-link></h3>
                <p>${t(`${key}Desc`)}</p>
              </div>
            `,
          )}
        </div>
      </div>
    </section>
    <section>
      <div class="wrap">
        <div class="heading">
          <h2><dy-link class="guide" href="/docs">${t('first')}</dy-link></h2>
          <dy-link href="/docs#join">${t('join')}</dy-link>
        </div>
        <ol>
          ${(['pick', 'host', 'invite'] as const).map(
            (key, i) =>
              html`<li>
                ${sprites[i]}
                <h3><b>0${i + 1}</b>${t(key)}</h3>
                    <p>${t(`${key}Desc`)}</p>
              </li>`,
          )}
        </ol>
      </div>
    </section>
    <section>
      <div class="wrap">
        <h2>${t('controls')}</h2>
        <div class="actions">
          ${(['pad', 'local', 'save'] as const).map((key) => html`<dy-link href=${`/docs#${key}`}>${t(key)}</dy-link>`)}
        </div>
      </div>
    </section>
    <section>
      <div class="wrap">
        <div class="heading">
          <h2>${t('faq')}</h2>
          <dy-link href="/docs#faq">${t('guide')}</dy-link>
        </div>
        <div class="answer">
          <h3>${t('noInstall')}</h3>
          <p>${t('noInstallDesc')}</p>
          <h3>${t('localQuestion')}</h3>
          <p>${t('localAnswer')}</p>
        </div>
      </div>
    </section>
  `;
}
