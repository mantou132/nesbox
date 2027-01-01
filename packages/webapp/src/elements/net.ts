import { genIcon } from 'duoyun-ui/lib/icons';

const onlineIcon = genIcon(
  '',
  raw`
    <path part="g2" d="M11 19h2v2h-2zm-4-3h2v2H7zm8 0h2v2h-2zm-6-2h6v2H9z"></path>
    <path part="g3" d="M4 13h2v2H4zm2-2h2v2H6zm2-2h8v2H8zm10 4h2v2h-2zm-2-2h2v2h-2z"></path>
    <path part="g4" d="M1 10h2v2H1zm20 0h2v2h-2zM3 8h2v2H3zm2-2h2v2H5zm2-2h10v2H7zm12 4h2v2h-2zm-2-2h2v2h-2z"></path>
  `,
);

const offlineIcon = genIcon(
  'M2 2h2v2h2v2h2v2h2v2h2v2h2v2h2v2h2v2h2v2h2v2h-2v-2h-2v-2h-2v-2h-2v-2h-2v-2h-2v-2H8V8H6V6H4V4H2zM9 4h8v2H9zm8 2h2v2h-2zm2 2h2v2h-2zm2 2h2v2h-2zM1 10h2v2H1zm2-2h2v2H3zm1 5h2v2H4zm3 3h2v2H7zm4 3h2v2h-2zm3-10h2v2h-2zm2 2h2v2h-2zm2 2h2v2h-2z',
);

const style = css`
  :host {
    display: contents;
  }
  dy-use {
    width: 1.2em;
  }
`;

@customElement('nesbox-net')
@adoptedStyle(style)
@shadow()
export class NesboxNetElement extends GemElement {
  @state effective: boolean;

  @mounted()
  #init = () => {
    navigator.connection?.addEventListener('change', this.update);
    addEventListener('online', this.update);
    addEventListener('offline', this.update);
    return () => {
      navigator.connection?.removeEventListener('change', this.update);
      removeEventListener('online', this.update);
      removeEventListener('offline', this.update);
    };
  };

  render = () => {
    const effectiveType = navigator.connection?.effectiveType;
    const selector =
      effectiveType === 'slow-2g' || effectiveType === '2g'
        ? 'dy-use::part(g3), dy-use::part(g4)'
        : effectiveType === '3g'
          ? 'dy-use::part(g4)'
          : 'none';

    return html`
      <style>
        ${selector} {
          opacity: 0.5;
        }
      </style>
      <dy-use .element=${navigator.onLine ? onlineIcon : offlineIcon}></dy-use>
    `;
  };
}
