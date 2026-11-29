import { defineConfig, devices } from '@playwright/test';
import { resolve } from 'node:path';

// Config LOCAL do cartão t_744caf42 (retomar) — não substitui playwright.config.ts.
// Roda o spec e2e/navegacao-modulos.spec.ts SEM o projeto `setup`: o próprio spec
// faz o login pela tela contra o banco LOCAL do conjunto (zapp-e2e-local). Nada aqui
// lê sessão salva nem fala com produção (R1).
const alvo = process.env.PLAYWRIGHT_BASE_URL ?? 'http://127.0.0.1:5173';
const porta = new URL(alvo).port || '5173';

export default defineConfig({
  testDir: resolve(process.cwd(), 'e2e'),
  reporter: 'line',
  retries: 0,
  workers: 1,
  use: {
    baseURL: alvo,
    trace: 'retain-on-failure',
    video: 'off',
  },
  projects: [
    {
      name: 'local',
      use: { ...devices['Desktop Chrome'], storageState: { cookies: [], origins: [] } },
    },
  ],
  webServer: {
    command: `VITE_CRM_INTEGRATION_ENABLED=true bun run dev -- --host 127.0.0.1 --port ${porta} --strictPort`,
    url: alvo,
    env: {
      ...process.env,
      VITE_CRM_INTEGRATION_ENABLED: process.env.VITE_CRM_INTEGRATION_ENABLED ?? 'true',
    },
    reuseExistingServer: false,
  },
});
