import { defineConfig, devices } from '@playwright/test';

const port = 4317;

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  timeout: 30_000,
  expect: { timeout: 8_000 },
  use: {
    baseURL: `http://127.0.0.1:${port}/`,
    // Uses the installed Google Chrome, so no Playwright browser download is needed.
    ...devices['Desktop Chrome'],
    channel: 'chrome',
    viewport: { width: 1280, height: 720 },
    trace: 'retain-on-failure'
  },
  webServer: {
    // Serve a fresh production bundle: the dev server compiles modules on request,
    // which stalls page loads when several workers start at once. --bypass-lock
    // lets the suite run beside `npm run dev`; the ports never collide.
    command: `npm exec -- vite build && npm exec -- vite preview --host 127.0.0.1 --port ${port} --strictPort --bypass-lock`,
    url: `http://127.0.0.1:${port}/`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000
  }
});
