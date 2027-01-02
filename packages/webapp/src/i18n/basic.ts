import { isServer } from '@mantou/gem/lib/server';
import { loadLocale } from 'duoyun-ui/lib/locale';
import type { ScGame } from 'src/generated/graphql';
import type zhCN from 'src/locales/zh-CN/basic.json';

import { i18n } from '$gemkit/i18n';

export { i18n };

export const langNames: Record<string, string> = {
  'zh-CN': '简体中文',
  'zh-TW': '繁体中文',
  en: 'English',
  ja: '日本語',
};

export type Locale = typeof zhCN;
export type LocaleKey = keyof Locale;

if (!isServer) {
  const loadUI = (code: string) =>
    loadLocale(code.startsWith('zh') ? import('duoyun-ui/locales/zh') : import('duoyun-ui/locales/en'));
  i18n.onChange = loadUI;
  loadUI(i18n.currentLanguage);
}

const jaRegExp = /\p{sc=Katakana}|\p{sc=Hiragana}/u;
const jaDescRegExp = /(\p{sc=Katakana}|\p{sc=Hiragana}){5}/gu;
const zhRegExp = /\p{sc=Han}/u;
const numberExp = /^[0-9- ]*$/;
export const isCurrentLang = (game: Pick<ScGame, 'name' | 'description'> | undefined) => {
  if (!game) return false;
  const text = numberExp.test(game.name) ? game.description : game.name;
  const lang =
    jaRegExp.test(text) || Number(game.description.match(jaDescRegExp)?.length) > 5
      ? 'ja'
      : zhRegExp.test(text)
        ? 'zh'
        : 'en';
  return lang === i18n.currentLanguage.split('-').shift()?.toLowerCase();
};
