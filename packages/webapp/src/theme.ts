import { mediaQuery } from '@mantou/gem/helper/mediaquery';
import { createTheme, getThemeStore } from '@mantou/gem/helper/theme';
import { isMtApp } from '@nesbox/mtapp';
import { darkTheme, theme as duoyunTheme } from 'duoyun-ui/lib/theme';
import { i18n } from 'src/i18n/basic';

export const themeNames = {
  get retro() {
    return i18n.get('enum.theme.retro');
  },
  get punk() {
    return i18n.get('enum.theme.punk');
  },
};

export type ThemeName = keyof typeof themeNames;
export const defaultTheme: ThemeName = 'retro';

const retroTheme = {
  ...darkTheme,
  primaryColor: '#ef9017',
  highlightColor: '#f4e6d9',
  textColor: '#f4e6d9',
  describeColor: '#817971',
  backgroundColor: '#141310',
  lightBackgroundColor: '#1e1e1a',
  hoverBackgroundColor: '#2f2f2a',
  borderColor: '#515151',
  disabledColor: '#333',
  titleBarColor: '#000',
  imageFilter: 'grayscale(0.1) contrast(90%) saturate(90%)',
  maskAlpha: '0.5',
  // same of light/dark
  // https://spectrum.adobe.com/page/color/#Semantic-colors
  informativeColor: '#2680eb',
  neutralColor: '#b3b3b3',
  positiveColor: '#2d9d78',
  noticeColor: '#e68619',
  negativeColor: '#e34850',
  focusColor: '#2680eb',
  normalRound: '0',
  smallRound: '0',
  gridGutter: isMtApp || mediaQuery.isPhone ? '16px' : '24px',
  popupZIndex: '2147483644',
  timingFunction: 'cubic-bezier(0.4, 0, 0.2, 1)',
  timingEasingFunction: 'cubic-bezier(0.16, 1, 0.29, 0.99)',
};

const punkTheme = {
  ...retroTheme,
  primaryColor: '#d4580e',
  highlightColor: '#fdfefe',
  textColor: '#ffe31d',
  describeColor: '#8196cf',
  backgroundColor: '#0b1e50',
  lightBackgroundColor: '#0a1d64',
  hoverBackgroundColor: '#0e2c73',
  borderColor: '#222b89',
  disabledColor: '#54566f',
  titleBarColor: '#0d0f1e',
  imageFilter: 'saturate(110%)',
  maskAlpha: '0.6',
};

const themes = { retro: retroTheme, punk: punkTheme };

export const theme = createTheme({ ...themes[defaultTheme] });
export const themeStore = getThemeStore(theme);

export function applyTheme(name: ThemeName) {
  theme(themes[name]);
  duoyunTheme(themeStore);
}

duoyunTheme(themeStore);
