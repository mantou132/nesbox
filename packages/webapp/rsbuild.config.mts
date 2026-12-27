import 'dotenv/config';

import { pluginGemkit } from '@mantou/gemkit/plugin';
import { defineConfig } from '@rsbuild/core';

import { canonicalOrigin } from './src/utils/url';

export default defineConfig(({ command, envMode }) => ({
  plugins: [
    pluginGemkit({
      title: 'NESBox',
      defaultLanguage: 'zh-CN',
      prefixDefaultLanguage: true,
      localeFile: 'basic.json',
      site: canonicalOrigin,
      sitemap: false,
      // 部署为静态文件，`wrangler.jsonc` 是 AI 搜索 Worker 的配置
      adapter: false,
      gem: {
        autoImport: {
          elements: {
            src: {
              'nesbox-*': '/elements/*',
              'm-*': '/modules/*',
            },
          },
          // 标题栏只在 Tauri 客户端加载。
          excludeElementFiles: ['pages/(app)/_layout.ts'],
        },
      },
    }),
  ],
  environments: {
    web: {
      source: { preEntry: command === 'dev' && envMode === 'mt' ? ['./src/mt-bridge.dev.ts'] : [] },
    },
  },
  resolve: {
    dedupe: ['@mantou/gem'],
    // tsconfig 中 `@mantou/fceux` 指向类型文件，打包时使用 JS
    aliasStrategy: 'prefer-alias',
    alias: { '@mantou/fceux$': '@mantou/fceux/fceux.js' },
  },
  tools: {
    rspack: {
      module: {
        rules: [
          // 着色器等 Rsbuild 不认识的文件
          { resourceQuery: /^\?raw$/, type: 'asset/source' },
          { test: /\.wasm$/, resourceQuery: /^\?url$/, type: 'asset/resource' },
          {
            // Emscripten 产物中 Node.js 的分支，wasm 通过 `locateFile` 和 `?url` 加载
            test: /[\\/]@mantou[\\/](fceux|fbneo)[\\/]/,
            parser: { url: false },
            resolve: { alias: { module: false } },
          },
        ],
      },
    },
  },
  source: {
    define: {
      'process.env.RELEASE': JSON.stringify(Date.now()),
      'process.env.COMMAND': JSON.stringify(command === 'build' ? 'build' : 'serve'),
      'process.env.API_BASE': JSON.stringify(process.env.API_BASE),
      'process.env.AI_BASE': JSON.stringify(process.env.AI_BASE),
    },
  },
  output: {
    sourceMap: { js: 'source-map' },
  },
  server: {
    host: '0.0.0.0',
    port: 3003,
  },
}));
