import { Modal } from 'duoyun-ui/elements/modal';
import { Toast } from 'duoyun-ui/elements/toast';
import { locale } from 'duoyun-ui/lib/locale';
import { fpsStyle } from 'src/elements/fps';
import { i18n } from 'src/i18n/basic';
import { pingStore } from 'src/netplay/client';

const style = css`
  button {
    background: none;
    border: none;
    padding: 0.25em;
    color: inherit;
    font: inherit;
    cursor: pointer;
    text-decoration: underline dotted;
    text-underline-offset: 0.25em;
  }
`;

@customElement('nesbox-ping')
@adoptedStyle(fpsStyle)
@adoptedStyle(style)
@connectStore(pingStore)
@shadow()
export class NesboxPingElement extends GemElement {
  #copy = async () => {
    const report = pingStore.diagnostics?.report();
    if (!report) return;
    try {
      await navigator.clipboard.writeText(report);
      Toast.open('success', locale.copySuccess);
    } catch {
      Modal.open({
        header: i18n.get('page.room.copyDiagnostics'),
        body: html`<textarea readonly rows="10" cols="36" .value=${report} @click=${(event: Event) => (event.target as HTMLTextAreaElement).select()}></textarea>`,
        disableDefaultCancelBtn: true,
      });
    }
  };

  render = () => {
    if (!pingStore.diagnostics) return html``;
    return html`
      <button type="button" title=${i18n.get('page.room.copyDiagnostics')} @click=${this.#copy}>
        Ping: ${pingStore.ping == null ? '…' : `${pingStore.ping}ms`}
      </button>
    `;
  };
}
