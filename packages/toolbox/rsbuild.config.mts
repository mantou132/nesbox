import { pluginGemkit } from '@mantou/gemkit/plugin';
import { defineConfig } from '@rsbuild/core';

export default defineConfig({
  plugins: [pluginGemkit({ title: 'NESBox Toolbox', titleTemplate: '%s - NESBox Toolbox', adapter: false })],
  resolve: { dedupe: ['@mantou/gem'] },
  output: { sourceMap: { js: 'source-map' } },
  server: { host: '0.0.0.0', port: 3004 },
});
