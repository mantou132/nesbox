import { history } from '@mantou/gem';
import { createPath } from 'duoyun-ui/elements/route';
import { setNesFile } from 'src/configure';
import { routes } from 'src/routes';
import { isValidGameFile, matchRoute } from 'src/utils/common';

window.launchQueue?.setConsumer(async (launchParams: any) => {
  if (!launchParams.files.length) return;
  // 为啥刷新还是会触发

  // https://github.com/WICG/file-system-access/blob/master/EXPLAINER.md#example-code
  const files = await Promise.all(launchParams.files.map((h: any) => h.getFile()));
  dropHandler(files);
});

export const dropHandler = (files: File[]) => {
  if (!matchRoute(routes.emulator)) {
    history.replace({ path: createPath(routes.emulator.pattern) });
  }
  setNesFile(files.find((e) => isValidGameFile(e.name)));
};
