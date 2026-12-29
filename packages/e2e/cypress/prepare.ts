export const testAccount = () => ({
  username: `test-${crypto.randomUUID().slice(0, 10)}`,
  password: crypto.randomUUID(),
});

export const submit = ({ username, password }: ReturnType<typeof testAccount>) => {
  cy.get('input[name=username]').type(username);
  cy.get('input[name=password]').type(password, { log: false });
  cy.get('[data-cy=submit]').click();
  cy.location('pathname').should('eq', '/games');
  cy.get('m-nav m-avatar').should('exist');
};

export const prepare = () => {
  cy.session('player', () => {
    cy.visit('/register');
    submit(testAccount());
  });
  cy.visit('/games');
  cy.get('m-game-item').should('exist');
};
