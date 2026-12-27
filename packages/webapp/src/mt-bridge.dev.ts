// @nesbox/mtapp 在模块初始化时检测桥接对象，必须在应用入口之前注册。
if (!Object.getOwnPropertyNames(window).some((name) => name.startsWith('__MT__APP__BRIDGE'))) {
  Object.assign(window, {
    __MT__APP__BRIDGE: {
      postMessage(message: string) {
        const { id, type, data } = JSON.parse(message);
        console.debug('[MT]', type, data);
        const detail = type === 'battery' ? { level: 1, charging: false } : undefined;
        queueMicrotask(() => window.dispatchEvent(new CustomEvent(`mtappmessage${id}`, { detail })));
      },
    },
  });
}
