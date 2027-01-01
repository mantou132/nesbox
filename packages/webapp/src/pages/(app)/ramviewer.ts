import { ComparerType, comparer } from 'duoyun-ui/lib/utils';
import { type BcMsgEvent, BcMsgType, type Ram } from 'src/constants';
import { icons } from 'src/icons';
import { routes } from 'src/routes';
import { theme } from 'src/theme';
import { createRamView, DataViewType, filterRamIndices } from 'src/utils/ram-view';

const style = css`
  :scope {
    display: flex;
    flex-direction: column;
    height: 0;
    flex-grow: 1;
    padding: 1em;
  }
  .header {
    display: flex;
    gap: 1em;
    margin-block-end: 1em;
    font-size: 0.875em;
  }
  .update-group dy-button {
    width: auto;
  }
  .list {
    height: 0;
    flex-grow: 1;
    overflow: auto;
    margin-inline: -1em;
    padding-inline: 1em;
  }
  .list-header,
  .list::part(item) {
    display: flex;
    padding: 0.5em 0;
    border-block-end: 1px solid ${theme.borderColor};
  }
  .list-header {
    font-weight: 500;
  }
  .list-header div,
  .list::part(column) {
    width: 33%;
  }
`;

@page({ title: routes.ramviewer.pageTitle })
@adoptedStyle(style)
export default class RamviewerPage extends GemElement {
  #state = createState({
    currentAddr: new Set<number>(),
    prevRam: { bytes: new Uint8Array(), map: new Uint32Array() } as Ram,
    ram: { bytes: new Uint8Array(), map: new Uint32Array() } as Ram,
    quickFilter: '' as ComparerType | '',
    valueFilter: '' as ComparerType | '',
    base: true,
    dataViewType: DataViewType.U8 as DataViewType,
  });

  #bc = new BroadcastChannel('');

  #view = createRamView(this.#state.ram, this.#state.prevRam, DataViewType.U8);
  #data: number[] = [];

  #filterOptions = [
    {
      label: 'None',
      value: '',
    },
    {
      label: 'Eq',
      value: ComparerType.Eq,
    },
    {
      label: 'Ne',
      value: ComparerType.Ne,
    },
    {
      label: 'Gt',
      value: ComparerType.Gt,
    },
    {
      label: 'Gte',
      value: ComparerType.Gte,
    },
    {
      label: 'Lt',
      value: ComparerType.Lt,
    },
    {
      label: 'Lte',
      value: ComparerType.Lte,
    },
  ];

  #viewOptions = [
    {
      label: DataViewType.U8,
    },
    {
      label: DataViewType.U16,
    },
    {
      label: DataViewType.U32,
    },
    {
      label: DataViewType.F32,
    },
  ];

  #renderRow = (index: number) => {
    const { data, prevData, addressAt } = this.#view;
    return html`
      <div part="column">${this.#getHexAddr(addressAt(index))}</div>
      <div part="column">${data[index]}</div>
      <div part="column">${prevData[index]}</div>
    `;
  };

  #getRowKey = (index: number) => this.#view.addressAt(index);

  #getRam = async () => {
    const req: BcMsgEvent = { id: performance.now().toString(), type: BcMsgType.RAM_REQ };
    this.#bc.postMessage(req);

    return new Promise<Ram>((resolve) => {
      const handle = ({ data }: MessageEvent<BcMsgEvent>) => {
        if (data.id === req.id && data.data) {
          this.#bc.removeEventListener('message', handle);
          resolve(data.data);
        }
      };
      this.#bc.addEventListener('message', handle);
    });
  };

  #snapshot = async () => {
    const newRam = await this.#getRam();
    const { ram, base } = this.#state;
    const currentAddr = new Set<number>();
    if (base && this.#data.length < this.#view.data.length) {
      for (const index of this.#data) currentAddr.add(this.#view.addressAt(index));
    }
    this.#state({ ram: newRam, prevRam: ram, currentAddr });
  };

  #getHexAddr = (v: number) => `0x${v.toString(16).toLowerCase().padStart(4, '0')}`;

  @memo((i) => [
    i.#state.ram,
    i.#state.prevRam,
    i.#state.dataViewType,
    i.#state.quickFilter,
    i.#state.valueFilter,
    i.#state.base,
    i.#state.currentAddr,
  ])
  #setData = () => {
    const { ram, prevRam, dataViewType, quickFilter, valueFilter, base, currentAddr } = this.#state;
    const view = createRamView(ram, prevRam, dataViewType);
    const restrictBase = base && currentAddr.size > 0;
    const addressFilter = valueFilter.startsWith('0x');
    const value = Number(valueFilter);
    this.#view = view;
    this.#data = filterRamIndices(
      view.data.length,
      quickFilter || valueFilter || restrictBase
        ? (index) => {
            if (valueFilter && !addressFilter && view.data[index] !== value) return false;
            if (quickFilter && !comparer(view.data[index], quickFilter, view.prevData[index])) return false;
            if (addressFilter || restrictBase) {
              const addr = view.addressAt(index);
              if (addressFilter && !this.#getHexAddr(addr).includes(valueFilter)) return false;
              if (restrictBase && !currentAddr.has(addr)) return false;
            }
            return true;
          }
        : undefined,
    );
  };

  @mounted()
  #init = () => {
    this.#snapshot();
    return () => this.#bc.close();
  };

  render = () => {
    const { quickFilter, valueFilter, base, dataViewType } = this.#state;

    return html`
      <div class="header">
        <dy-switch
          neutral="informative"
          .checked=${base}
          @change=${({ detail }: CustomEvent<boolean>) => this.#state({ base: detail })}
        >
          Base
        </dy-switch>
        <dy-select
          .options=${this.#viewOptions}
          placeholder="Data View"
          @change=${({ detail }: CustomEvent<DataViewType>) => this.#state({ dataViewType: detail })}
          .value=${dataViewType}
        ></dy-select>
      </div>
      <div class="header">
        <dy-input-group class="update-group">
          <dy-button color="neutral" @click=${this.#snapshot}>Update</dy-button>
          <dy-button
            small
            type="reverse"
            color="neutral"
            aria-label="Clear"
            .icon=${icons.close}
            @click=${() => {
              this.#state({
                currentAddr: new Set(),
                ram: { bytes: new Uint8Array(), map: new Uint32Array() },
                prevRam: { bytes: new Uint8Array(), map: new Uint32Array() },
                valueFilter: '',
                quickFilter: '',
              });
              this.#snapshot();
            }}
          ></dy-button>
        </dy-input-group>
        <dy-select
          .options=${this.#filterOptions}
          placeholder="Quick Filter"
          @change=${({ detail }: CustomEvent<ComparerType>) => this.#state({ quickFilter: detail, valueFilter: '' })}
          .value=${quickFilter}
        ></dy-select>
        <dy-input
          placeholder="Addr/Value Filter"
          clearable
          @change=${({ detail }: CustomEvent<string>) =>
            this.#state({ valueFilter: detail.toLowerCase() as ComparerType, quickFilter: '' })}
          @clear=${() => this.#state({ valueFilter: '' })}
          .value=${valueFilter}
        ></dy-input>
      </div>
      <div class="list-header">
        <div>Addr(HEX)</div>
        <div>Now</div>
        <div>Prev</div>
      </div>
      <dy-list
        class="list"
        .items=${this.#data}
        .key=${this.#view}
        .renderItem=${this.#renderRow}
        .getKey=${this.#getRowKey}
        .infinite=${true}
      ></dy-list>
    `;
  };
}
