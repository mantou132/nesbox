import { theme } from 'src/theme';

export const siteStyle = css`
  :scope {
    display: block;
  }
  * {
    box-sizing: border-box;
  }
  .wrap,
  article {
    width: min(90%, 75rem);
    margin: auto;
  }
  dy-link,
  dy-active-link {
    text-decoration: underline;
    color: ${theme.primaryColor};
    text-underline-offset: 0.28em;
  }
  .button {
    display: inline-flex;
    text-decoration: none;
    color: inherit;
  }
  dy-link:not(.button):hover,
  dy-active-link:hover {
    color: #ffda74;
  }
  :focus-visible {
    outline: 3px solid #ffda74;
    outline-offset: 4px;
  }
  h1,
  h2,
  h3 {
    line-height: 1.25;
    margin: 0;
    text-wrap: balance;
  }
  h1 {
    font-size: clamp(2.1rem, 4vw, 3.65rem);
    letter-spacing: -0.035em;
  }
  h2 {
    font-size: clamp(1.6rem, 3vw, 2.1rem);
  }
  h3 {
    font-size: 1.25rem;
  }
  p {
    color: color-mix(in srgb, ${theme.textColor} 30%, ${theme.describeColor});
    margin: 0.75rem 0 1.5rem;
    white-space: pre-line;
  }
  .actions {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 1rem;
  }
  .button dy-button {
    width: 100%;
    font-size: inherit;
    font-weight: 600;
    height: 3rem;
  }
  .button dy-button::part(button) {
    padding-inline: 1.15em;
    gap: 0.55em;
  }
  .button:is(:hover, :focus-visible) dy-button {
    filter: brightness(1.15);
  }
  .button:active dy-button {
    filter: brightness(0.92);
  }
  article {
    max-width: 48rem;
    padding: 3rem 0 6rem;
    min-height: 70vh;
  }
  article h2 {
    margin: 2em 0 0.75em;
    border-top: 1px solid ${theme.borderColor};
    padding-top: 1em;
  }
  article h3 {
    margin-top: 1.6em;
  }
  .preview {
    display: block;
    cursor: zoom-in;
  }
  .preview img {
    max-width: 100%;
    height: auto;
  }
  [id] {
    scroll-margin-top: 2rem;
  }
  @media (max-width: 48em) {
    .button dy-button::part(button) {
      padding-inline: 0.9em;
    }
  }
`;
