import {defineConfig,devices} from '@playwright/test';

export default defineConfig({
  testDir:'./tests/e2e',fullyParallel:false,forbidOnly:!!process.env.CI,timeout:process.env.CI?120_000:90_000,
  snapshotPathTemplate:'{testDir}/{testFilePath}-snapshots/{arg}{ext}',
  retries:process.env.CI?1:0,workers:2,
  reporter:process.env.CI?'github':'list',
  // Foco na fila (padrão do app depois do 1º uso) esconde sugestão e alertas de Hoje; os testes partem do painel completo.
  use:{baseURL:'http://127.0.0.1:4173',storageState:{cookies:[],origins:[{origin:'http://127.0.0.1:4173',localStorage:[{name:'studytrack.dailyFocus',value:'off'}]}]},screenshot:'only-on-failure',trace:'retain-on-failure',video:'retain-on-failure'},
  webServer:{command:'npm run serve',url:'http://127.0.0.1:4173',reuseExistingServer:!process.env.CI,timeout:30_000},
  projects:[{name:'chromium',use:{...devices['Desktop Chrome']}}]
});
