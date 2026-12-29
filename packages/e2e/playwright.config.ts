import { defineConfig } from '@playwright/test';

const websiteURL = process.env.E2E_WEBSITE_URL;
const baseURL = process.env.E2E_BASE_URL || 'http://localhost:3015';

export default defineConfig({
  projects: [
    { name: 'app', testDir: './tests' },
    // The redesigned site can be served from a separate checkout.
    ...(websiteURL ? [{ name: 'website', testDir: './website', use: { baseURL: websiteURL } }] : []),
  ],
  timeout: 45000,
  expect: { timeout: 10000 },
  workers: 2,
  use: {
    baseURL,
    // Chromium must resolve both local WebRTC peers on the same machine.
    launchOptions: { args: ['--disable-features=WebRtcHideLocalIpsWithMdns'] },
    permissions: ['screen-wake-lock'],
    locale: 'en-US',
    actionTimeout: 8000,
    viewport: { width: 1024, height: 640 },
    trace: 'retain-on-failure',
    testIdAttribute: 'data-cy',
  },
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: 'yarn --cwd ../webapp start --port 3015',
        env: { API_BASE: 'http://localhost:8080' },
        url: baseURL,
      },
});
