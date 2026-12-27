import { routes } from 'src/routes';

const style = css`
  :scope {
    display: flex;
    flex-direction: column;
    height: 80vh;
    align-items: center;
    width: min(90vw, 45em);
    margin: auto;
    text-align: center;
  }
`;
@page({ title: routes.privacy.pageTitle })
@adoptedStyle(style)
export default class PrivacyPage extends GemElement {
  render = () => {
    return html`
      <dy-heading lang="en">Privacy Policy</dy-heading>
      <dy-paragraph lang="en">
        NESBox's server will save your registered account and your favorite game list, and NESBox guarantees that it
        will not review and disclose these information. Apart from this, NESBox will not collect and request any other
        personal data from you.
      </dy-paragraph>
    `;
  };
}
