import 'src/views/login';

import { contentsContainer } from 'duoyun-ui/lib/styles';
import { routes } from 'src/routes';

@page({ title: routes.login.pageTitle })
@adoptedStyle(contentsContainer)
export default class LoginPage extends GemElement {
  @template()
  #content = () => html`<p-login></p-login>`;
}
