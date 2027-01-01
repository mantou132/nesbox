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
  :scope {
    display: block;
    min-width: 0;
  }
  :scope[all] {
    min-height: 100vh;
  }
  .heading {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.65rem;
    margin-block-end: 1rem;
  }
  .heading dy-heading {
    display: flex;
    align-items: center;
    gap: 0.65rem;
    flex-shrink: 0;
    font-size: clamp(1.15rem, 2vw, 1.5rem);
    line-height: 1.3;
    margin-block: 0;
  }
  .heading dy-heading::before {
    content: '';
    display: block;
    height: 0.95em;
    width: 3px;
    border-radius: 1px;
    background: ${theme.primaryColor};
  }
  dy-select,
  dy-picker {
    width: 8em;
    padding-block: 0;
    border: 1px solid ${theme.borderColor};
    border-radius: ${theme.smallRound};
    background-color: ${theme.lightBackgroundColor};
  }
  .list::part(list) {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 10.5rem), 1fr));
    grid-template-rows: max-content;
    grid-gap: clamp(0.75rem, 1.5vw, 1.25rem);
  }
  :scope:is([recent], [new]) .list::part(list) {
    grid-template-columns: repeat(5, minmax(0, 1fr));
  }
  @media (max-width: 979px) {
    :scope:is([recent], [new]) .list::part(list) {
      grid-template-columns: repeat(4, minmax(0, 1fr));
    }
  }
  @media ${mediaQuery.PHONE} {
    .heading {
      margin-block-end: 0.75rem;
    }
    :scope .list::part(list),
    :scope:is([recent], [new]) .list::part(list) {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      grid-gap: 0.75rem;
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

  #onChangeKind = ({ detail }: CustomEvent<(ScGameKind | '')[]>) => {
    if (detail.includes('')) {
      changeQuery(queryKeys.GAME_KIND, null);
    } else {
      changeQuery(queryKeys.GAME_KIND, detail.filter(isNotNullish));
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
        savedList = { key: listKey(), state: list.persistentState };
      }
    } else if (this.#initialState && !list.scrollContainer.scrollTop) {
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
          `
          : this.new
            ? html`
            <div class="heading">
              <dy-heading lv="3">${i18n.get('page.games.new')}</dy-heading>
            </div>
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
                        changeQuery(queryKeys.GAME_SERIES, detail)}
                    ></dy-picker>
                    <dy-select
                      .dropdownStyle=${{ width: '8em' }}
                      .placeholder=${i18n.get('page.game.maxPlayer')}
                      .value=${this.#gamePlayer}
                      .options=${['', '1', '2', '4'].map((value) => ({
                        value,
                        label: value ? i18n.get('page.game.player', value) : i18n.get('global.noLimit'),
                      }))}
                      @change=${({ detail }: CustomEvent<string>) => changeQuery(queryKeys.GAME_PLAYER, detail)}
                    ></dy-select>
                  `
              }
            </div>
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
