import { githubRelease, githubRepo } from 'src/constants';
import { theme } from 'src/theme';
import { detectDevice, getInstallers, systems } from 'src/utils/installers';

import { buttonLink, pageInfo, play, t } from './_shared';
import { siteStyle } from './_styles';

const style = css`
  .row {
    display: flex;
    align-items: center;
    gap: 1rem;
    flex-wrap: wrap;
    margin: 1rem 0;
  }
  strong {
    color: ${theme.primaryColor};
  }
  small {
    color: #ffda74;
  }
`;

@page(pageInfo('/download', 'download', 'downloadDesc'))
@adoptedStyle(siteStyle)
@adoptedStyle(style)
export default class DownloadPage extends GemElement {
  #state = createState({ downloads: undefined as ReturnType<typeof getInstallers> | undefined });

  @mounted()
  #load = () => {
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]);
    const releases = fetch(`https://api.github.com/repos/${githubRepo}/releases?per_page=30`, { signal }).then(
      (res) => {
        if (!res.ok) throw new Error(res.statusText);
        return res.json();
      },
    );
    Promise.all([releases, detectDevice(navigator)])
      .then(([data, device]) => this.#state({ downloads: getInstallers(data, device) }))
      .catch(() => {
        if (!controller.signal.aborted) this.#state({ downloads: { platforms: [], recommended: undefined } });
      });
    return () => controller.abort();
  };

  @template()
  #content = () => {
    const { downloads } = this.#state;
    return html`
      <article>
        <h1>${t('download')}</h1>
        <p>${t('downloadDesc')}</p>
        <p>${t('install')}</p>
        <div class="actions">
          ${play()}
          <dy-link href=${githubRelease}>${t('releases')}</dy-link>
          <dy-link href="/docs#webapp">${t('guide')}</dy-link>
        </div>
        <p role="status">${!downloads ? t('loading') : downloads.platforms.length ? '' : t('failed')}</p>
        ${downloads?.platforms.map(
          ({ system, files }) => html`
            <h2>${systems[system]}</h2>
            <p>${t(system)}</p>
            ${files.map(
              (file) => html`
                <div class="row">
                  ${buttonLink(file.href, `${file.abis.join(' / ') || t('unknown')} · ${file.format.toUpperCase()}`)}
                  <dy-link href=${`${githubRelease}/tag/${encodeURIComponent(file.version)}`}>${file.version}</dy-link>
                  ${file.beta ? html`<small>${t('beta')}</small>` : ''}
                  ${file === downloads.recommended ? html`<strong>${t('recommended')}</strong>` : ''}
                </div>
              `,
            )}
          `,
        )}
      </article>
    `;
  };
}
