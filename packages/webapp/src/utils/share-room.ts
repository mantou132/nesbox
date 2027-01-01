import { QueryString } from '@mantou/gem';
import { createPath } from 'duoyun-ui/elements/route';
import { Toast } from 'duoyun-ui/elements/toast';
import { locale } from 'duoyun-ui/lib/locale';
import { getStringFromTemplate } from 'duoyun-ui/lib/utils';
import { queryKeys } from 'src/constants';
import { i18n } from 'src/i18n/basic';
import { routes } from 'src/routes';

export function shareRoom(roomId: number, gameName: string) {
  const url = `${location.origin}${createPath(routes.games.pattern)}${new QueryString({
    [queryKeys.JOIN_ROOM]: String(roomId),
  })}`;
  return navigator.share
    ? navigator
        .share({ url, text: getStringFromTemplate(i18n.get('menu.game.shareDesc', gameName)) })
        .catch(() => undefined)
    : navigator.clipboard.writeText(url).then(() => Toast.open('success', locale.copySuccess));
}
