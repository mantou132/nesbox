import { i18n } from 'src/i18n/basic';
import zhCN from 'src/locales/zh-CN/homepage.json';

export type Locale = typeof zhCN;
export type LocaleKey = keyof Locale;

export const homepageI18n = i18n.createSubModule<typeof zhCN>('homepage', {
  [i18n.fallbackLanguage]: zhCN,
  'zh-TW': () => import('src/locales/zh-TW/homepage.json'),
  en: () => import('src/locales/en/homepage.json'),
  ja: () => import('src/locales/ja/homepage.json'),
});
