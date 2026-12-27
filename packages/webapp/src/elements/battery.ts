import { theme } from 'src/theme';

const batteryIcon = raw`
  <svg viewBox="0 0 24 24" fill="currentColor">
    <rect fill="none" height="24" width="24"/>
    <path d="M17,5v16c0,0.55-0.45,1-1,1H8c-0.55,0-1-0.45-1-1V5c0-0.55,0.45-1,1-1h2V2h4v2h2C16.55,4,17,4.45,17,5z"/>
    <path part="used" d="M15,6H9v4h6V6z"/>
    <path part="charging" d="M14.5 11l-3 6v-4h-2l3-6v4z" />
  </svg>
`;

const style = css`
  :host {
    display: contents;
  }
  dy-use {
    width: 1.2em;
    transform: rotate(90deg) scale(1.2, 1.1);
  }
  dy-use::part(used) {
    fill: ${theme.backgroundColor};
    transform-origin: right top;
    transform-box: fill-box;
  }
  dy-use::part(charging) {
    fill: ${theme.backgroundColor};
    stroke-width: 3px;
    paint-order: stroke;
    stroke: currentColor;
  }
`;

@customElement('nesbox-battery')
@adoptedStyle(style)
@shadow()
export class NesboxBatteryElement extends GemElement {
  #state = createState({
    charging: false,
    level: 1,
  });

  @mounted()
  #init = () => {
    const battery = navigator.getBattery();
    const update = async () => {
      const { level, charging } = await battery;
      this.#state({ level, charging });
    };
    update();
    // 部分环境只返回电量快照，不支持事件订阅。
    battery.then((bm) => {
      bm.addEventListener?.('levelchange', update);
      bm.addEventListener?.('chargingchange', update);
    });
    return () => {
      battery.then((bm) => {
        bm.removeEventListener?.('levelchange', update);
        bm.removeEventListener?.('chargingchange', update);
      });
    };
  };

  render = () => {
    const { charging, level } = this.#state;
    return html`
      <style>
        dy-use {
          color: ${level < 0.1 ? theme.negativeColor : theme.textColor};
        }
        dy-use::part(used) {
          transform: scaleY(${Math.min(Math.floor((1 - level) / 0.25), 3.45)});
        }
        dy-use::part(charging) {
          display: ${charging ? 'block' : 'none'};
        }
      </style>
      <dy-use .element=${batteryIcon}></dy-use>
    `;
  };
}
