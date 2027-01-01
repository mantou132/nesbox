import { history } from '@mantou/gem';
import { mediaQuery } from '@mantou/gem/helper/mediaquery';
import { isMtApp } from '@nesbox/mtapp';
import type { DuoyunListElement, PersistentState } from 'duoyun-ui/elements/list';
import { isNotNullish } from 'duoyun-ui/lib/types';
import { queryKeys } from 'src/constants';
import { gameKindList, gameSeriesList } from 'src/enums';
import { ScGameKind, type ScGameSeries } from 'src/generated/graphql';
import { i18n } from 'src/i18n/basic';
import { icons } from 'src/icons';
import { store } from 'src/store';
import { theme } from 'src/theme';
import { changeQuery } from 'src/utils/common';

const style = css`
  :scope[all] {
    min-height: 100vh;
  }
  dy-heading {
    margin-block: 0;
  }
  dy-select,
  dy-picker {
    width: 8em;
    padding-block: 0;
    border: none;
    background-color: ${theme.hoverBackgroundColor};
  }
  dy-divider {
    margin-block-start: calc(${theme.gridGutter} / 2);
    margin-block-end: ${theme.gridGutter};
  }
  .heading {
    display: flex;
    align-items: center;
    gap: 1em;
  }
  .list::part(list) {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(12em, 1fr));
    grid-template-rows: max-content;
    grid-gap: 2rem;
  }
  @media ${mediaQuery.PHONE} {
    .list::part(list) {
      grid-template-columns: repeat(auto-fill, minmax(8em, 1fr));
      grid-gap: ${theme.gridGutter};
    }
  }
`;

// 只缓存 all 列表，不然串数据
let savedList: { key: string; state: PersistentState } | undefined;

const listKey = () => JSON.stringify([i18n.currentLanguage, routeStore.path, String(routeStore.query)]);

@customElement('m-game-list')
@adoptedStyle(style)
@connectStore(store)
@connectStore(routeStore)
@connectStore(navigationStore)
export class MGameListElement extends GemElement {
  @boolattribute favorite: boolean;
  @boolattribute recent: boolean;
  @boolattribute new: boolean;
  @boolattribute all: boolean;
  @numattribute length: number;

  #listRef = createRef<DuoyunListElement>();

  #favSet = new Set(store.favoriteIds);
  @memo(() => [store.favoriteIds])
  #resetFav = () => {
    this.#favSet = new Set(store.favoriteIds);
  };

  get #data() {
    if (this.new) {
      return store.gameIds?.slice(store.gameIds.length - this.length).reverse();
    } else if (this.recent) {
      return store.recentGameIds?.slice(0, this.length);
    } else if (this.favorite) {
      return store.favoriteIds;
    } else {
      return store.gameIds;
    }
  }

  get #gameKinds() {
    return routeStore.query.getAll(queryKeys.GAME_KIND);
  }

  get #gameSeries() {
    return routeStore.query.get(queryKeys.GAME_SERIES);
  }

  get #gamePlayer() {
    return routeStore.query.get(queryKeys.GAME_PLAYER);
  }

  #filterScroll?: { key: string; top: number };

  #changeFilter = (...args: Parameters<typeof changeQuery>) => {
    // A query-only navigation gets a new history key, so GemKit resets the page scroll.
    // Preserve the position of the filter section, not the previous virtual list window.
    const top = this.#filterScroll?.top ?? this.getBoundingClientRect().top;
    if (!changeQuery(...args)) return;
    savedList = undefined;
    this.#filterScroll = { key: history.currentKey, top };
  };

  #onChangeKind = ({ detail }: CustomEvent<(ScGameKind | '')[]>) => {
    if (detail.includes('')) {
      this.#changeFilter(queryKeys.GAME_KIND, null);
    } else {
      this.#changeFilter(queryKeys.GAME_KIND, detail.filter(isNotNullish));
    }
  };

  #renderItem = (id: number) => {
    const game = store.games[id];
    if (!game) return html``;
    return html`<m-game-item .game=${game} .favorited=${this.#favSet.has(id)}></m-game-item>`;
  };

  #getKey = (id: number) => id;

  #filteredData?: number[] = [];
  @memo((i) => [
    i.length,
    store.topGameIds,
    // mt app need immediately update
    isMtApp && store.favoriteIds,
    // filter
    i.all ? routeStore.query.toString() : '',
  ])
  #setFilteredData = () => {
    if (this.#data === store.gameIds) {
      this.#filteredData = this.#data?.filter((id) => {
        const game = store.games[id];
        if (!game) return true;
        const kinds = this.#gameKinds.flatMap((k) =>
          k === ScGameKind.Rts
            ? [k, ScGameKind.Tbs, ScGameKind.Slg, ScGameKind.Tbg]
            : k === ScGameKind.Other
              ? [k, ScGameKind.Pzg, ScGameKind.Rcg]
              : k,
        );
        const series = this.#gameSeries;
        const players = this.#gamePlayer;
        return (
          (!kinds.length || (game.kind && kinds.includes(game.kind))) &&
          (!series || game.series === series) &&
          (!players || game.maxPlayer === Number(players))
        );
      });
    } else {
      this.#filteredData = this.#data;
    }
  };

  get #initialState() {
    return this.all && savedList?.key === listKey() ? savedList.state : undefined;
  }

  @effect(() => [navigationStore.pending])
  #rememberPosition = () => {
    const list = this.#listRef.value;
    if (!this.all || !list?.isConnected) return;

    if (navigationStore.pending) {
      if (routeStore.path !== history.getParams().path) {
        this.#filterScroll = undefined;
        savedList = { key: listKey(), state: list.persistentState };
      }
      return;
    }

    const filterScroll = this.#filterScroll;
    this.#filterScroll = undefined;
    if (filterScroll?.key === history.currentKey) {
      // The new results have rendered and GemKit has performed its own scroll restoration.
      list.scrollContainer.scrollBy({
        top: this.getBoundingClientRect().top - filterScroll.top,
        behavior: 'instant',
      });
      return;
    }

    if (this.#initialState && !list.scrollContainer.scrollTop) {
      // 应用内返回会创建新的历史记录，Gemkit 在列表挂载后将它滚到顶部。
      list.scrollContainer.scrollTop = this.#initialState.scrollTop;
    }
  };

  render = () => {
    if ((this.recent || this.new) && (!this.#data || this.#data.length < 4)) {
      return null;
    }
    return html`
      ${
        this.recent
          ? html`
            <div class="heading">
              <dy-heading lv="3">${i18n.get('page.games.recent')}</dy-heading>
            </div>
            <dy-divider></dy-divider>
          `
          : this.new
            ? html`
            <div class="heading">
              <dy-heading lv="3">${i18n.get('page.games.new')}</dy-heading>
            </div>
            <dy-divider></dy-divider>
          `
            : this.favorite
              ? ''
              : html`
            <div class="heading">
              <dy-heading lv="3">${i18n.get('page.games.all')}</dy-heading>
              <span style="flex-grow: 1;"></span>
              ${
                mediaQuery.isPhone
                  ? html`
                    <dy-use
                      .element=${icons.tune}
                      style=${styleMap({ width: '1.5em', position: 'relative', overflow: 'hidden' })}
                    >
                      <select
                        multiple
                        style=${styleMap({ opacity: 0, position: 'absolute', inset: '0' })}
                        @change=${({ target }: Event) =>
                          this.#onChangeKind(
                            new CustomEvent('', {
                              detail: [...(target as HTMLSelectElement).options]
                                .filter((e) => e.selected)
                                .map((e) => e.value as ScGameKind),
                            }),
                          )}
                      >
                        ${gameKindList.map((e) => html`<option value=${e.value}>${i18n.get(e.label)}</option>`)}
                      </select>
                    </dy-use>
                  `
                  : html`
                    <dy-select
                      style="width: 12em;"
                      .dropdownStyle=${{ width: '12em' }}
                      .multiple=${true}
                      .placeholder=${i18n.get('page.game.kind')}
                      .value=${this.#gameKinds}
                      .options=${gameKindList.map((e) => ({ ...e, label: i18n.get(e.label) }))}
                      @change=${this.#onChangeKind}
                    ></dy-select>
                    <dy-picker
                      .placeholder=${i18n.get('page.game.series')}
                      .value=${this.#gameSeries}
                      .options=${gameSeriesList.map((e) => ({ ...e, label: i18n.get(e.label) }))}
                      @change=${({ detail }: CustomEvent<ScGameSeries | ''>) =>
                        this.#changeFilter(queryKeys.GAME_SERIES, detail)}
                    ></dy-picker>
                    <dy-select
                      .dropdownStyle=${{ width: '8em' }}
                      .placeholder=${i18n.get('page.game.maxPlayer')}
                      .value=${this.#gamePlayer}
                      .options=${['', '1', '2', '4'].map((value) => ({
                        value,
                        label: value ? i18n.get('page.game.player', value) : i18n.get('global.noLimit'),
                      }))}
                      @change=${({ detail }: CustomEvent<string>) => this.#changeFilter(queryKeys.GAME_PLAYER, detail)}
                    ></dy-select>
                  `
              }
            </div>
            <dy-divider></dy-divider>
          `
      }
      <dy-list
        ${this.#listRef}
        class="list"
        .items=${this.#filteredData}
        .key=${store.favoriteIds}
        .infinite=${this.all}
        .getKey=${this.#getKey}
        .renderItem=${this.#renderItem}
        .persistentState=${this.#initialState}
      ></dy-list>
    `;
  };
}
