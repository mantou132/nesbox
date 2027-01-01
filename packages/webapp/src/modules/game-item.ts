import { history } from '@mantou/gem';
import { mediaQuery } from '@mantou/gem/helper/mediaquery';
import { createPath } from 'duoyun-ui/elements/route';
import { paramKeys, viewTransitionName } from 'src/constants';
import { gamePlatformMap } from 'src/enums';
import { i18n } from 'src/i18n/basic';
import { icons } from 'src/icons';
import { routes } from 'src/routes';
import { createRoom, favoriteGame } from 'src/services/api';
import type { Game } from 'src/store';
import { theme } from 'src/theme';
import { setViewTransitionName } from 'src/utils/common';
import { getCDNSrc } from 'src/utils/url';

const style = css`
  :scope {
    position: relative;
    display: flex;
    flex-direction: column;
    min-width: 0;
    background: ${theme.lightBackgroundColor};
    border: 1px solid ${theme.borderColor};
    border-radius: ${theme.normalRound};
    overflow: hidden;
    transition: border-color 0.18s, background-color 0.18s;
  }
  .artwork {
    position: relative;
    overflow: hidden;
    background: ${theme.backgroundColor};
  }
  .cover {
    cursor: pointer;
    display: block;
    width: 100%;
    aspect-ratio: 503 / 348;
    object-fit: cover;
    image-rendering: pixelated;
    filter: ${theme.imageFilter};
    transition: transform 0.25s ${theme.timingEasingFunction};
  }
  .play {
    position: absolute;
    inset: auto auto 0.65rem 0.65rem;
    height: 2.1rem;
    font-size: 0.8rem;
    font-weight: 600;
    box-shadow: 0 2px 12px #0008;
    transition: opacity 0.15s;
    cursor: pointer;
  }
  :scope:not(:hover):not(:focus-within) .play {
    opacity: 0;
    pointer-events: none;
  }
  .info {
    display: flex;
    align-items: center;
    gap: 0.35rem;
    padding: 0.65rem 0.65rem 0.65rem 0.8rem;
    min-width: 0;
  }
  .content {
    flex: 1;
    min-width: 0;
  }
  .title {
    font-weight: 600;
    font-size: 0.92rem;
    line-height: 1.35;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .meta {
    color: ${theme.describeColor};
    font-size: 0.72rem;
    margin-block-start: 0.25rem;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .favorite {
    flex-shrink: 0;
    width: 2rem;
    height: 2rem;
    font-size: 0.9rem;
    cursor: pointer;
  }
  .favorite::part(button) {
    padding: 0;
    border: none;
    background: transparent;
    color: ${theme.describeColor};
  }
  :scope[favorited] .favorite::part(button) {
    color: ${theme.primaryColor};
  }
  :scope:focus-within {
    border-color: ${theme.primaryColor};
  }
  @media (hover: hover) {
    :scope:hover {
      border-color: color-mix(in srgb, ${theme.primaryColor} 70%, ${theme.borderColor});
      background: ${theme.hoverBackgroundColor};
    }
    :scope:hover .cover {
      transform: scale(1.025);
    }
    .favorite:hover::part(button) {
      color: ${theme.primaryColor};
    }
  }
  @media (prefers-reduced-motion: reduce) {
    :scope,
    .cover,
    .play {
      transition: none;
    }
    :scope:hover .cover {
      transform: none;
    }
  }
`;

@customElement('m-game-item')
@adoptedStyle(style)
export class MGameItemElement extends GemElement {
  @boolattribute favorited: boolean;

  @property game: Game;

  #onFavoriteClick = (evt: Event) => {
    evt.stopPropagation();
    favoriteGame(this.game.id, !this.favorited);
    (evt.target as HTMLElement).blur?.();
  };

  #onGameClick = async () => {
    await createRoom({ gameId: this.game.id, private: false });
  };

  #onMoreClick = (evt: Event) => {
    setViewTransitionName(this, viewTransitionName.PREVIEW);
    evt.stopPropagation();
    history.push({
      path: createPath(routes.game.pattern, {
        [paramKeys.GAME_ID]: String(this.game.id),
      }),
    });
  };

  render = () => {
    const platform = this.game.platform && gamePlatformMap[this.game.platform];
    return html`
      <div class="artwork">
        <img draggable="false" class="cover" @click=${this.#onMoreClick} src=${getCDNSrc(this.game.preview)} alt=${this.game.name} />
        <dy-button data-cy="start" class="play" small ?hidden=${mediaQuery.isPhone} @click=${this.#onGameClick}>
          ${i18n.get('page.game.start')}
        </dy-button>
      </div>
      <div class="info">
        <div class="content">
          <div class="title" title=${this.game.name}>${this.game.name}</div>
          <div class="meta" v-if=${!!platform || !!this.game.maxPlayer}>
            ${platform ? i18n.get(platform) : ''}
            ${platform && this.game.maxPlayer ? ' · ' : ''}
            ${this.game.maxPlayer ? i18n.get('page.game.player', String(this.game.maxPlayer)) : ''}
          </div>
        </div>
        <dy-button
          data-cy="favorite"
          class="favorite"
          small
          square
          borderless
          title=${this.favorited ? i18n.get('tooltip.game.cancelFavorite') : i18n.get('tooltip.game.favorite')}
          aria-label=${this.favorited ? i18n.get('tooltip.game.cancelFavorite') : i18n.get('tooltip.game.favorite')}
          @click=${this.#onFavoriteClick}
          .icon=${this.favorited ? icons.favorited : icons.favorite}
        ></dy-button>
      </div>
    `;
  };
}
