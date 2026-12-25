import { theme } from 'duoyun-ui/lib/theme';
import { tools } from 'src/tools';

const style = css`
  :scope {
    font-family: -apple-system, system-ui, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial,
      'Noto Sans', 'PingFang SC', sans-serif, 'Apple Color Emoji', 'Segoe UI Emoji', 'Segoe UI Symbol',
      'Noto Color Emoji';
    -moz-osx-font-smoothing: grayscale;
    -webkit-font-smoothing: antialiased;
    display: flex;
    height: 100dvh;
    background-color: ${theme.backgroundColor};
    overflow: auto;
    scrollbar-width: thin;
    -webkit-overflow-scrolling: touch;
    font-size: 0.9rem;
  }
  nav {
    flex-shrink: 0;
    width: 16em;
    height: 100%;
    display: flex;
    flex-direction: column;
    box-sizing: border-box;
    background-color: ${theme.lightBackgroundColor};
    padding-block: calc(2 * ${theme.gridGutter});
    padding-inline: ${theme.gridGutter};
  }
  .logo {
    font-size: 3em;
    padding: 0.2em;
    margin-block: 0 0.5em;
  }
  .main-container {
    height: 100%;
    overflow: auto;
    flex-grow: 1;
    min-width: auto;
  }
  .main {
    margin: auto;
    padding: calc(2 * ${theme.gridGutter});
    max-width: 80em;
  }
`;

@layout()
// Include Duoyun's theme variables in the prerendered layout.
@adoptedStyle(theme)
@adoptedStyle(style)
export default class ToolboxLayout extends GemElement {
  @template()
  #content = () => html`
    <nav>
      <div class="logo">🧰</div>
      <dy-side-navigation .items=${Object.values(tools)}></dy-side-navigation>
    </nav>
    <div class="main-container">
      <main class="main" aria-label="Content">
        <gemkit-outlet></gemkit-outlet>
      </main>
    </div>
  `;
}
