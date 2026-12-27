export const canonicalOrigin = 'https://nesbox.xianqiao.wang';
const corsOrigin = 'https://files.xianqiao.wang';

export const getCorSrc = (url: string) => {
  return `${corsOrigin}/${url}`;
};

export const getCDNSrc = (url: string) => {
  // return `https://nesbox-cdn.liuben.fun/${url}`;
  return getCorSrc(url);
};
