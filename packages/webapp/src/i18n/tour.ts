import { i18n } from 'src/i18n/basic';
import zhCN from 'src/locales/zh-CN/tour.json';

export type Locale = typeof zhCN;
export type LocaleKey = keyof Locale;

export const tourI18n = i18n.createSubModule<typeof zhCN>('tour', {
  [i18n.fallbackLanguage]: zhCN,
  'zh-TW': () => import('src/locales/zh-TW/tour.json'),
  en: () => import('src/locales/en/tour.json'),
  ja: () => import('src/locales/ja/tour.json'),
});
