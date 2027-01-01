import { history } from '@mantou/gem';
import { mediaQuery } from '@mantou/gem/helper/mediaquery';
import { createPath } from 'duoyun-ui/elements/route';
import { marked } from 'marked';
import { paramKeys, viewTransitionName } from 'src/constants';
import { gamePlatformMap } from 'src/enums';
import { i18n } from 'src/i18n/basic';
import { routes } from 'src/routes';
import { createRoom } from 'src/services/api';
import { store } from 'src/store';
import { theme } from 'src/theme';
import { setViewTransitionName } from 'src/utils/common';
import { getCDNSrc } from 'src/utils/url';

const domParser = new DOMParser();

const style = css`
  :scope {
    display: flex;
    flex-direction: column;
    gap: clamp(1.5rem, 3vw, 2.5rem);
    box-sizing: border-box;
    max-width: 90rem;
    min-height: 100%;
    margin-inline: auto;
    padding: ${theme.gridGutter};
  }
  .featured {
    position: relative;
    isolation: isolate;
    overflow: hidden;
    border-radius: calc(2 * ${theme.normalRound});
    border: 1px solid ${theme.borderColor};
    background: ${theme.lightBackgroundColor};
  }
  .featured::before {
    content: '';
    position: absolute;
    inset: -2rem;
    z-index: -1;
    background: var(--featured-image, none) center / cover no-repeat;
    filter: blur(2rem) saturate(0.8);
    opacity: 0.26;
  }
  .featured::after {
    content: '';
    position: absolute;
    inset: 0;
    z-index: -1;
    background: linear-gradient(90deg, ${theme.backgroundColor} 0%,
      color-mix(in srgb, ${theme.backgroundColor} 92%, transparent) 42%,
      color-mix(in srgb, ${theme.lightBackgroundColor} 25%, transparent));
  }
  .top {
    cursor: pointer;
    aspect-ratio: auto;
    height: clamp(16rem, 29vw, 22rem);
    background-image: none;
    color: ${theme.highlightColor};
  }
  .top::part(img) {
    inset: 1.25rem 1.5rem 1.25rem auto;
    margin: auto;
    width: 44%;
    height: calc(100% - 2.5rem);
    object-fit: contain;
    object-position: center;
    border-radius: ${theme.normalRound};
  }
  .top::part(content) {
    box-sizing: border-box;
    inset: 0 auto 0 0;
    width: 54%;
    max-width: none;
    padding: 1.5rem clamp(1.25rem, 4vw, 3rem) 2.5rem;
    gap: 0.6rem;
  }
  .top::part(tag) {
    display: inline-flex;
    align-items: center;
    max-width: 100%;
    padding: 0.3rem 0.55rem;
    background: color-mix(in srgb, ${theme.primaryColor} 13%, transparent);
    border: 1px solid color-mix(in srgb, ${theme.primaryColor} 45%, transparent);
    border-radius: ${theme.smallRound};
    color: ${theme.primaryColor};
    line-height: 1.2;
    font-size: 0.75rem;
    font-weight: 600;
    font-style: normal;
    letter-spacing: 0.04em;
    margin: 0;
  }
  .top::part(title) {
    font-size: clamp(1.75rem, 3.7vw, 2.8rem);
    line-height: 1.15;
    letter-spacing: -0.035em;
    margin: 0;
    overflow-wrap: anywhere;
  }
  .top::part(description) {
    color: ${theme.describeColor};
    font-size: 0.95rem;
    line-height: 1.6;
    margin: 0;
    display: -webkit-box;
    -webkit-line-clamp: 3;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .top::part(button) {
    font-size: 0.95rem;
    font-weight: 700;
    height: 2.85rem;
    margin-block-start: 0.45rem;
    border-radius: ${theme.normalRound};
    cursor: pointer;
  }
  .top::part(nav) {
    justify-content: flex-start;
    inset: auto 0 0.5rem clamp(1.25rem, 4vw, 3rem);
    color: ${theme.primaryColor};
  }
  @media ${mediaQuery.PHONE} {
    :scope {
      padding: ${theme.gridGutter};
      gap: 1.5rem;
    }
    .top {
      height: clamp(19rem, 87vw, 24rem);
    }
    .featured::after {
      background: linear-gradient(0deg, ${theme.backgroundColor} 5%,
        color-mix(in srgb, ${theme.backgroundColor} 95%, transparent) 36%,
        color-mix(in srgb, ${theme.backgroundColor} 10%, transparent) 85%);
    }
    .top::part(img) {
      inset: 0.65rem 0.65rem auto;
      width: calc(100% - 1.3rem);
      height: 54%;
      margin: 0;
      object-fit: contain;
    }
    .top::part(content) {
      width: 100%;
      inset: 0;
      padding: 0.8rem 1rem 1.9rem;
      gap: 0.35rem;
      justify-content: flex-end;
      pointer-events: none;
    }
    .top::part(tag) {
      font-size: 0.68rem;
    }
    .top::part(title) {
      font-size: clamp(1.25rem, 6vw, 1.75rem);
    }
    .top::part(description) {
      display: none;
    }
    .top::part(button) {
      height: 2.2rem;
      font-size: 0.8rem;
      margin: 0;
      pointer-events: auto;
    }
    .top::part(nav) {
      inset: auto 0 0.2rem 1rem;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .top::part(img),
    .top::part(content) {
      animation: none;
    }
  }
`;

@customElement('p-games')
@adoptedStyle(style)
@connectStore(store)
export class PGamesElement extends GemElement {
  #state = createState({ index: 0 });
  #media = matchMedia('(min-width: 980px)');

  get #gamesLength() {
    return this.#media.matches ? 5 : 4;
  }

  @mounted()
  #init = () => {
    this.#media.addEventListener('change', this.update);
    return () => this.#media.removeEventListener('change', this.update);
  };

  render = () => {
    const topData = store.topGameIds?.flatMap((id) => {
      const game = store.games[id];
      if (!game) return [];
      const platform = game.platform && gamePlatformMap[game.platform];
      return [
        {
          onClick: (evt: PointerEvent) => {
            setViewTransitionName((evt.currentTarget as HTMLElement).querySelector('img'), viewTransitionName.PREVIEW);
            history.push({ path: createPath(routes.game.pattern, { [paramKeys.GAME_ID]: String(id) }) });
          },
          description: domParser
            .parseFromString(marked.parse(game.description), 'text/html')
            .body.textContent?.trim()
            .slice(0, 150),
          img: getCDNSrc(game.preview || ''),
          title: game.name,
          tag: platform ? i18n.get(platform) : '',
          action: {
            text: i18n.get('page.game.start'),
            handle: () => createRoom({ private: false, gameId: id }),
          },
        },
      ];
    });
    const featuredImage = (topData?.[this.#state.index] || topData?.[0])?.img;

    return html`
      <div
        v-if=${!!topData?.length}
        class="featured"
        style=${styleMap({ '--featured-image': featuredImage ? `url(${JSON.stringify(featuredImage)})` : 'none' })}
      >
        <dy-carousel
          class="top"
          .items=${topData}
          .interval=${7000}
          @change=${({ detail }: CustomEvent<number>) => this.#state({ index: detail })}
        ></dy-carousel>
      </div>
      <m-game-list class="list" .recent=${true} .length=${this.#gamesLength}></m-game-list>
      <m-game-list class="list" .new=${true} .length=${this.#gamesLength}></m-game-list>
      <m-game-list class="list" .all=${true}></m-game-list>
    `;
  };
}
