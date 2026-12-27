import { getWebManifestURL } from 'duoyun-ui/helper/webapp';
import { configure, navStore } from 'src/configure';
import { isSafari } from 'src/constants';
import { i18n } from 'src/i18n/basic';
import { themeStore } from 'src/theme';

const style = css`
  :scope {
    display: none;
  }
`;

@customElement('m-meta')
@client()
@connectStore(themeStore)
@connectStore(navStore)
@adoptedStyle(style)
export class ModuleMetaElement extends GemElement {
  #state = createState({ manifest: undefined as string | undefined });

  @mounted()
  #init = () => {
    const initManifest = async () => {
      const { genWebManifest } = await import('src/webmanifest');
      this.effect(
        () => this.#state({ manifest: getWebManifestURL(genWebManifest()) }),
        () => [i18n.currentLanguage, configure.theme],
      );
    };
    if (document.readyState === 'complete') initManifest();
    else addEventListener('load', initManifest, { once: true });
  };

  render = () => {
    const { manifest } = this.#state;
    return html`
      <dy-reflect>
        <meta
          name="theme-color"
          content=${navStore.room ? '#000' : isSafari ? themeStore.backgroundColor : themeStore.titleBarColor}
        />
        <link v-if=${!!manifest} rel="manifest" href=${manifest} />
      </dy-reflect>
    `;
  };
}
