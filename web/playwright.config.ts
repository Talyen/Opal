import { defineConfig, devices } from '@playwright/test';

const port = 4317;

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // Two simultaneous software-rendered Pixi stages can starve input and bitmap decoding.
  workers: process.env.CI ? 1 : undefined,
  reporter: process.env.CI ? 'github' : 'list',
  timeout: process.env.CI ? 60_000 : 30_000,
  expect: { timeout: 8_000 },
  use: {
    baseURL: `http://127.0.0.1:${port}/`,
    // Uses the installed Google Chrome, so no Playwright browser download is needed.
    ...devices['Desktop Chrome'],
    channel: 'chrome',
    viewport: { width: 1280, height: 720 },
    // Preserve CSS coordinates while reducing the WebGL pixel load on hosted runners.
    deviceScaleFactor: process.env.CI ? 0.5 : 1,
    trace: { mode: 'retain-on-failure', screenshots: false }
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
