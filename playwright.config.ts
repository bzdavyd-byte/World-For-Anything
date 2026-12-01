import { defineConfig, devices } from '@playwright/test';

// Если в системе уже есть Chrome, укажи путь: PW_CHROME=/usr/bin/google-chrome npm test
const executablePath = process.env.PW_CHROME || undefined;
const gl = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];

export default defineConfig({
  testDir: 'tests',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:4173/',
    screenshot: 'only-on-failure',
    launchOptions: { executablePath, args: gl },
  },
  webServer: {
    command: 'npm run build && npx vite preview --port 4173 --strictPort',
    url: 'http://localhost:4173/',
    reuseExistingServer: true,
    timeout: 180_000,
  },
  projects: [
    { name: 'desktop', testIgnore: /fallback\.spec/, use: { viewport: { width: 1280, height: 800 } } },
    { name: 'mobile', testIgnore: /fallback\.spec|screens\.spec/, use: { ...devices['Pixel 7'], browserName: 'chromium', launchOptions: { executablePath, args: gl } } },
    { name: 'no-webgl', testMatch: /fallback\.spec/, use: { viewport: { width: 390, height: 844 }, launchOptions: { executablePath, args: ['--disable-webgl', '--disable-3d-apis'] } } },
  ],
});
