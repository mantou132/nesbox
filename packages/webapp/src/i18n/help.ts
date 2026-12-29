import { i18n } from 'src/i18n/basic';
import zhCN from 'src/locales/zh-CN/help.json';

export type Locale = typeof zhCN;
export type LocaleKey = keyof Locale;

export const helpI18n = i18n.createSubModule<typeof zhCN>('help', {
  [i18n.fallbackLanguage]: zhCN,
  'zh-TW': () => import('src/locales/zh-TW/help.json'),
  en: () => import('src/locales/en/help.json'),
  ja: () => import('src/locales/ja/help.json'),
});

const topics = ['webapp', 'addFriendFail', 'room', 'lag', 'ping', 'audio', 'input', 'flashButton'] as const;

export function getHelpTopics() {
  return topics.map((key) => {
    const [question, ...lines] = helpI18n.get(key).split('\n');
    return { key, question, answer: lines.join('\n') };
  });
}
