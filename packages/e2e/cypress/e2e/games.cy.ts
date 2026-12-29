import { prepare, submit, testAccount } from '../prepare';

// A local dev server may be configured to use the public API.
beforeEach(() => {
  cy.intercept({ method: 'POST', pathname: '**/guestgraphql', middleware: true }, (req) => {
    expect(new URL(req.url).hostname, 'Use a local API_BASE for E2E').to.be.oneOf(['localhost', '127.0.0.1', '[::1]']);
  });
});

context('Accounts', () => {
  it('switches between login and registration', () => {
    cy.visit('/login');
    cy.get('p-login .actions dy-action-text').click();
    cy.location('pathname').should('eq', '/register');
    cy.get('p-login .actions dy-action-text').click();
    cy.location('pathname').should('eq', '/login');
  });

  it('registers, logs out and signs in again', () => {
    const account = testAccount();
    cy.visit('/register');
    submit(account);
    cy.get('m-nav m-avatar').click();
    cy.contains('[role=option]', account.username).click();
    cy.location('pathname').should('eq', '/login');
    submit(account);
    cy.get('m-nav m-avatar').click();
    cy.contains('[role=option]', account.username);
  });
});

context('Games', () => {
  beforeEach(prepare);

  it('adds and removes a favorite', () => {
    cy.get('m-game-item').first().as('game');
    cy.get('@game').find('[data-cy=favorite]').click({ force: true });
    cy.get('@game').should('have.attr', 'favorited');
    cy.get('@game').find('[data-cy=favorite]').click({ force: true });
    cy.get('@game').should('not.have.attr', 'favorited');
  });

  it('finds a game by title', () => {
    cy.get('m-game-item .title')
      .first()
      .invoke('text')
      .then((title) => {
        cy.get('[data-cy=search]').click();
        cy.get('m-search').find('input').type(title, { parseSpecialCharSequences: false });
        cy.get('m-search dy-options').contains('[role=option]', title).should('be.visible');
      });
  });

  it('searches help with the ? command', () => {
    cy.get('[data-cy=search]').click();
    cy.get('m-search').find('input').type('?').should('have.value', '').type('ping');
    cy.get('m-search dy-options').find('dy-alert').should('exist');
  });

  it('saves a joypad binding and hint volume', () => {
    cy.get('m-nav m-avatar').click();
    cy.get('dy-contextmenu').find('[role=option]').first().click();
    cy.get('m-keybinding').find('nesbox-gamepad').should('have.length', 2);
    cy.intercept('POST', '**/graphql?operationName=updateAccount').as('save');
    cy.get('nesbox-gamepad').first().find('.up').click().type('z');
    cy.wait('@save').its('response.body.data.updateAccount').should('exist');
    cy.get('nesbox-gamepad').first().find('.up').should('have.prop', 'value').should('deep.equal', ['z']);
    cy.get('m-settings').find('[role=tab]').eq(2).click();
    cy.get('m-sound-settings').find('dy-slider').should('have.length', 3).first().as('volume');
    cy.get('@volume').type('{uparrow}', { force: true });
    cy.get('@volume').should('have.prop', 'value', 11);
    cy.get('@volume').find('.mark').trigger('end', { force: true });
    cy.wait('@save')
      .its('response.body.data.updateAccount.settings')
      .then(JSON.parse)
      .its('volume.hint')
      .should('eq', 0.11);
  });
});

it('visits rooms, starts a favorite, invites a player and returns to favorites', () => {
  const guest = testAccount();
  cy.intercept('POST', '**/guestgraphql?operationName=register').as('registerGuest');
  cy.visit('/register');
  submit(guest);
  cy.wait('@registerGuest')
    .then(({ request, response }) => {
      return { url: new URL('graphql', request.url).href, token: response!.body.data.register.token };
    })
    .as('guestApi', { type: 'static' });
  cy.session('host', () => {
    cy.visit('/register');
    submit(testAccount());
  });
  cy.visit('/games');
  cy.get('m-game-item').first().find('[data-cy=favorite]').click({ force: true });
  cy.get('m-game-item[favorited]').should('exist');
  for (const path of ['/rooms', '/favorites']) {
    cy.get(`nesbox-nav-link[pattern="${path}"]`).click();
    cy.location('pathname').should('eq', path);
  }
  cy.get('m-game-item[favorited]').first().find('[data-cy=start]').click({ force: true });
  cy.location('pathname').should('match', /^\/room\/\d+$/);
  cy.get('dy-contextmenu').find('dy-card dy-button[color=cancel]').click();
  cy.get('dy-contextmenu').should('not.exist');
  cy.get('m-stage').rightclick({ force: true });
  cy.get('dy-contextmenu').find('[role=option]').first().click();
  cy.get('dy-modal').find('input').type(guest.username);
  cy.intercept('POST', '**/graphql?operationName=createInvite').as('invite');
  cy.get('dy-modal').find('tap-button').last().click();
  cy.wait('@invite').its('response.body.data.createInvite').should('exist');
  cy.location('pathname').then((path) => {
    cy.get<{ url: string; token: string }>('@guestApi').then(({ url, token }) => {
      cy.request({
        url,
        method: 'POST',
        log: false,
        headers: { Authorization: `Bearer ${token}` },
        body: { query: 'query { invites { room { id } } }' },
      })
        .its('body.data.invites.0.room.id')
        .should('eq', Number(path.split('/').pop()));
    });
  });
  cy.get('[data-cy=back]').click();
  cy.location('pathname').should('eq', '/favorites');
});
