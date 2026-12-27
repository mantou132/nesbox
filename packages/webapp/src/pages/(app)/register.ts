import 'src/views/login';

import { contentsContainer } from 'duoyun-ui/lib/styles';
import { routes } from 'src/routes';

@page({ title: routes.register.pageTitle })
@adoptedStyle(contentsContainer)
export default class RegisterPage extends GemElement {
  @template()
  #content = () => html`<p-login .register=${true}></p-login>`;
}
