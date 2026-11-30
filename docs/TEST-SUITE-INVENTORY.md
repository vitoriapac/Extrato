# Inventário da suíte de testes

Gerado por `node scripts/audit-test-suite.mjs`. Base medida: `4b4fe2334fc1be960ae8b416975bc8f1f5bb9555`.

415 arquivos Node e 84 arquivos E2E. Integrações existentes estão em tests/unit; não há uma suíte de integração separada.

## Tempos observados

| Grupo                          | Casos |        Tempo |
| ------------------------------ | ----: | -----------: |
| Unit UTC                       |   644 | 11.4806372 s |
| Unit America/Sao_Paulo         |   644 | 16.6828374 s |
| E2E full UTC                   |   234 |       1836 s |
| E2E timezone America/Sao_Paulo |    47 |        324 s |

Medições locais em Windows, não tempos do GitHub Actions. Duração por arquivo E2E é a soma dos tempos reportados dos casos; não somar para obter duração total, pois há dois workers. Unitários têm somente tempo agregado, não medição por arquivo. Valores arredondados do reporter não são benchmarks precisos. Fixtures e helpers não contam como testes executáveis.

## Arquivos

Área e criticidade são indicações iniciais pelo nome; o contrato e os imports devem ser revistos antes de eliminar cobertura. Declarações estáticas não equivalem ao número de casos executados. Estabilidade/flakiness não foi inferida de uma única execução.

| Arquivo                                                | Runner  | Área sugerida         | Criticidade | Segundos observados | Papéis                                     | Screenshot   |
| ------------------------------------------------------ | ------- | --------------------- | ----------- | ------------------: | ------------------------------------------ | ------------ |
| tests/e2e/accessibility.spec.js                        | browser | Aplicação             | functional  |               193.4 | journey, demo, viewport                    | none         |
| tests/e2e/achievement-notice.spec.js                   | browser | Aplicação             | functional  |                   — | journey, demo                              | none         |
| tests/e2e/achievement-projection.spec.js               | browser | Trajetória            | visual      |               157.7 | journey, visual-comparison, demo, viewport | windows-only |
| tests/e2e/achievement-strategy.spec.js                 | browser | Aplicação             | functional  |                   4 | journey, viewport                          | none         |
| tests/e2e/action-first-mobile.spec.js                  | browser | Aplicação             | functional  |                52.2 | journey, demo, viewport                    | none         |
| tests/e2e/adherence-target.spec.js                     | browser | Aderência             | critical    |                 2.5 | journey, viewport                          | none         |
| tests/e2e/adherence.spec.js                            | browser | Aderência             | critical    |               128.4 | journey, visual-comparison, demo, viewport | windows-only |
| tests/e2e/agenda-evolution.spec.js                     | browser | Aplicação             | functional  |                   — | journey, demo                              | none         |
| tests/e2e/backup-schema24-cycle.spec.js                | browser | Backup                | critical    |                 5.1 | journey                                    | none         |
| tests/e2e/chart-sizes.spec.js                          | browser | Aplicação             | functional  |                   — | journey, demo, viewport                    | none         |
| tests/e2e/comfort.spec.js                              | browser | Aplicação             | functional  |                   — | journey, demo, viewport                    | none         |
| tests/e2e/concurseiro-elite-flows.spec.js              | browser | Aplicação             | functional  |                   — | journey, demo                              | none         |
| tests/e2e/consolidated-signals.spec.js                 | browser | Datas                 | critical    |                 2.6 | journey                                    | none         |
| tests/e2e/csp.spec.js                                  | browser | Aplicação             | functional  |                 2.3 | journey                                    | none         |
| tests/e2e/daily-execution.spec.js                      | browser | Aplicação             | critical    |               106.6 | journey, visual-comparison, demo, viewport | windows-only |
| tests/e2e/demo.spec.js                                 | browser | Demo                  | functional  |                 150 | journey, demo, viewport                    | none         |
| tests/e2e/error-analysis.spec.js                       | browser | Aplicação             | functional  |                11.6 | journey, demo                              | none         |
| tests/e2e/error-notebook-and-a11y.spec.js              | browser | Aplicação             | functional  |                   — | journey, demo, viewport                    | none         |
| tests/e2e/essential-mode.spec.js                       | browser | Aplicação             | functional  |                   — | journey, demo                              | none         |
| tests/e2e/evidence-calibration.spec.js                 | browser | Aplicação             | functional  |                 7.8 | journey, viewport                          | none         |
| tests/e2e/exam-import.spec.js                          | browser | Inteligência da prova | critical    |                45.2 | journey                                    | none         |
| tests/e2e/exam-intelligence-hierarchy.spec.js          | browser | Inteligência da prova | functional  |                 7.9 | journey, viewport                          | none         |
| tests/e2e/exam-intelligence-readonly.spec.js           | browser | Inteligência da prova | functional  |                 3.3 | journey                                    | none         |
| tests/e2e/exam-json-import.spec.js                     | browser | Inteligência da prova | critical    |                 5.1 | journey, viewport                          | none         |
| tests/e2e/exam-matrix.spec.js                          | browser | Inteligência da prova | functional  |                 3.8 | journey, viewport                          | none         |
| tests/e2e/exam-scope.spec.js                           | browser | Inteligência da prova | critical    |                 2.1 | journey                                    | none         |
| tests/e2e/export-reminder.spec.js                      | browser | Aplicação             | functional  |                   — | journey                                    | none         |
| tests/e2e/final-visual-polish.spec.js                  | browser | Visual                | visual      |               330.2 | journey, demo, viewport                    | none         |
| tests/e2e/goals-groups.spec.js                         | browser | Metas                 | functional  |                 4.6 | journey, viewport                          | none         |
| tests/e2e/historical-capacity.spec.js                  | browser | Capacidade            | critical    |                 1.6 | journey                                    | none         |
| tests/e2e/legacy-backup.spec.js                        | browser | Backup                | critical    |                 2.9 | journey                                    | none         |
| tests/e2e/multi-exam.spec.js                           | browser | Inteligência da prova | functional  |                   — | journey                                    | none         |
| tests/e2e/navigation-hash.spec.js                      | browser | Aplicação             | functional  |                   — | journey                                    | none         |
| tests/e2e/onboarding.spec.js                           | browser | Onboarding            | functional  |                60.1 | journey, viewport                          | none         |
| tests/e2e/performance-diagnosis-lean.spec.js           | browser | Desempenho            | functional  |                   — | journey, demo                              | none         |
| tests/e2e/performance-evidence-dumps.spec.js           | browser | Desempenho            | functional  |                   — | journey, demo                              | none         |
| tests/e2e/performance-fold-depth.spec.js               | browser | Desempenho            | functional  |                   — | journey, demo                              | none         |
| tests/e2e/performance-numbers.spec.js                  | browser | Desempenho            | functional  |                   — | journey, demo                              | none         |
| tests/e2e/performance-preparation-reading.spec.js      | browser | Desempenho            | functional  |                   — | journey, demo, viewport                    | none         |
| tests/e2e/performance-reading-guides.spec.js           | browser | Desempenho            | functional  |                   — | journey, demo                              | none         |
| tests/e2e/performance-tablist.spec.js                  | browser | Desempenho            | functional  |                   — | journey, demo, viewport                    | none         |
| tests/e2e/planning-subtabs.spec.js                     | browser | Planejamento          | critical    |                   — | journey, demo, viewport                    | none         |
| tests/e2e/planning-sustainability.spec.js              | browser | Sustentabilidade      | critical    |               168.8 | journey, visual-comparison, demo, viewport | windows-only |
| tests/e2e/planning.spec.js                             | browser | Planejamento          | critical    |                63.5 | journey, demo, viewport                    | none         |
| tests/e2e/preparation-signals.spec.js                  | browser | Aplicação             | functional  |                 3.7 | journey, viewport                          | none         |
| tests/e2e/product-consolidation.spec.js                | browser | Aplicação             | functional  |                23.9 | journey, demo, viewport                    | none         |
| tests/e2e/progressive-list.spec.js                     | browser | Aplicação             | functional  |                 5.6 | journey, viewport                          | none         |
| tests/e2e/pt-br-format.spec.js                         | browser | Aplicação             | functional  |                   — | journey, demo, viewport                    | none         |
| tests/e2e/pwa.spec.js                                  | browser | Aplicação             | functional  |                 9.5 | journey, viewport                          | none         |
| tests/e2e/question-goal-split.spec.js                  | browser | Metas                 | functional  |                   — | journey, demo                              | none         |
| tests/e2e/quick-flows.spec.js                          | browser | Aplicação             | functional  |                   — | journey, demo, viewport                    | none         |
| tests/e2e/recent-flows.spec.js                         | browser | Aplicação             | functional  |               144.4 | journey, demo, viewport                    | none         |
| tests/e2e/recommendation-outcome.spec.js               | browser | Recomendações         | functional  |                19.5 | journey, demo                              | none         |
| tests/e2e/recovery-preview-ux.spec.js                  | browser | Recuperação           | critical    |                74.4 | journey, visual-comparison, demo, viewport | windows-only |
| tests/e2e/refinement-visual.spec.js                    | browser | Visual                | visual      |               122.4 | journey, visual-comparison, demo, viewport | windows-only |
| tests/e2e/release-gate.spec.js                         | browser | Aplicação             | functional  |                97.8 | journey, demo, viewport                    | none         |
| tests/e2e/reload-persistence.spec.js                   | browser | Aplicação             | functional  |                   — | journey                                    | none         |
| tests/e2e/reports.spec.js                              | browser | Aplicação             | functional  |                79.3 | journey, demo                              | none         |
| tests/e2e/responsive-smoke.spec.js                     | browser | Responsividade        | visual      |                   — | journey                                    | none         |
| tests/e2e/responsive.spec.js                           | browser | Responsividade        | visual      |               806.5 | journey, demo, viewport                    | none         |
| tests/e2e/session-bookmark.spec.js                     | browser | Sessões               | functional  |                   — | journey, demo                              | none         |
| tests/e2e/sessions.spec.js                             | browser | Sessões               | functional  |                14.9 | journey                                    | none         |
| tests/e2e/smoke.spec.js                                | browser | Aplicação             | functional  |                 4.6 | journey                                    | none         |
| tests/e2e/stability-phase-comparison.spec.js           | browser | Aplicação             | functional  |                21.1 | journey, demo, viewport                    | none         |
| tests/e2e/strategic-cycle.spec.js                      | browser | Aplicação             | functional  |                42.7 | journey, viewport                          | none         |
| tests/e2e/strategic-focus-history.spec.js              | browser | Aplicação             | critical    |                 3.3 | journey, viewport                          | none         |
| tests/e2e/strategic-history.spec.js                    | browser | Aplicação             | critical    |                   8 | journey, viewport                          | none         |
| tests/e2e/structured-content-import.spec.js            | browser | Aplicação             | critical    |                11.8 | journey                                    | none         |
| tests/e2e/study-action-cycle.spec.js                   | browser | Aplicação             | functional  |                13.2 | journey                                    | none         |
| tests/e2e/subject-accuracy-target.spec.js              | browser | Aplicação             | functional  |                 6.4 | journey, viewport                          | none         |
| tests/e2e/subject-color.spec.js                        | browser | Aplicação             | functional  |                   — | journey, viewport                          | none         |
| tests/e2e/subject-compare-modes.spec.js                | browser | Aplicação             | functional  |                   — | journey, demo                              | none         |
| tests/e2e/today-achievements.spec.js                   | browser | Aplicação             | functional  |                   — | journey, demo, viewport                    | none         |
| tests/e2e/topic-strategy.spec.js                       | browser | Aplicação             | functional  |                18.1 | journey, demo                              | none         |
| tests/e2e/undo-delete.spec.js                          | browser | Aplicação             | functional  |                   — | journey, demo                              | none         |
| tests/e2e/ux-baseline.spec.js                          | browser | Aplicação             | visual      |                70.6 | journey, visual-comparison, demo, viewport | windows-only |
| tests/e2e/verticalized-syllabus-and-cycle.spec.js      | browser | Aplicação             | functional  |                   — | journey, demo                              | none         |
| tests/e2e/visual-consolidation.spec.js                 | browser | Visual                | visual      |               125.4 | journey, visual-comparison, demo, viewport | windows-only |
| tests/e2e/visual-density.spec.js                       | browser | Visual                | visual      |               183.6 | journey, viewport                          | none         |
| tests/e2e/visual-language.spec.js                      | browser | Visual                | visual      |                24.2 | journey, viewport                          | none         |
| tests/e2e/visual-regression.spec.js                    | browser | Visual                | visual      |                66.9 | journey, visual-comparison, demo, viewport | windows-only |
| tests/e2e/weekly-adherence.spec.js                     | browser | Aderência             | critical    |                21.9 | journey, demo, viewport                    | none         |
| tests/e2e/weekly-focus-visual.spec.js                  | browser | Visual                | visual      |                 8.3 | journey, viewport                          | none         |
| tests/e2e/what-if-and-final-stretch.spec.js            | browser | Aplicação             | functional  |                   — | journey, demo                              | none         |
| tests/unit/a11y-announcements.test.js                  | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/abacatepay-webhook-logic.test.js            | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/achievement-notice.test.js                  | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/achievement-progress-note.test.js           | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/achievement-projection-history.test.js      | node    | Trajetória            | critical    |                   — | contract                                   | none         |
| tests/unit/achievement-projection.test.js              | node    | Trajetória            | functional  |                   — | contract                                   | none         |
| tests/unit/achievement-renderer.test.js                | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/achievement-unlocks.test.js                 | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/achievement-view-model.test.js              | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/achievements-controller-cache.test.js       | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/achievements-controller.test.js             | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/activity-heatmap.test.js                    | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/adaptive-planning-renderer.test.js          | node    | Planejamento          | critical    |                   — | contract                                   | none         |
| tests/unit/adaptive-planning.test.js                   | node    | Planejamento          | critical    |                   — | contract                                   | none         |
| tests/unit/adherence-change-explanation.test.js        | node    | Aderência             | critical    |                   — | contract                                   | none         |
| tests/unit/adherence-labels.test.js                    | node    | Aderência             | critical    |                   — | contract                                   | none         |
| tests/unit/adherence-model.test.js                     | node    | Aderência             | critical    |                   — | contract                                   | none         |
| tests/unit/adherence-presentation.test.js              | node    | Aderência             | critical    |                   — | contract                                   | none         |
| tests/unit/adherence-target.test.js                    | node    | Aderência             | critical    |                   — | contract                                   | none         |
| tests/unit/admin-backoffice.test.js                    | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/alert-lifecycle.test.js                     | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/allocation-balance-view-model.test.js       | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/amicro-chart-transitions.test.js            | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/analytics-view-model.test.js                | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/analytics.test.js                           | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/app-footer.test.js                          | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/app-foundation.test.js                      | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/app-selectors.test.js                       | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/app-state-store.test.js                     | node    | Estado                | critical    |                   — | contract                                   | none         |
| tests/unit/application-bootstrap.test.js               | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/application-lifecycle.test.js               | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/application-renderer.test.js                | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/approval-metrics.test.js                    | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/approval-tab-controller.test.js             | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/backup-modal-controller.test.js             | node    | Backup                | critical    |                   — | contract                                   | none         |
| tests/unit/backup-restore-controller.test.js           | node    | Backup                | critical    |                   — | contract                                   | none         |
| tests/unit/backup-validator.test.js                    | node    | Backup                | critical    |                   — | contract                                   | none         |
| tests/unit/bancas.test.js                              | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/batch-question-entry.test.js                | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/beginner-gate.test.js                       | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/blueprint-weights.test.js                   | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/bundle-size-budget.test.js                  | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/calendar-controller.test.js                 | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/calendar-load.test.js                       | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/calendar-projection.test.js                 | node    | Trajetória            | functional  |                   — | contract                                   | none         |
| tests/unit/calendar-tab-controller.test.js             | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/candidate-and-banca-strategy.test.js        | node    | Datas                 | critical    |                   — | contract                                   | none         |
| tests/unit/capacity-informed.test.js                   | node    | Capacidade            | critical    |                   — | contract                                   | none         |
| tests/unit/capacity-review-preview.test.js             | node    | Capacidade            | critical    |                   — | contract                                   | none         |
| tests/unit/career-benchmark-card.test.js               | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/career-benchmarks.test.js                   | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/cebraspe-mastery-and-recency.test.js        | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/chart-primitives.test.js                    | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/chart-size.test.js                          | node    | Aplicação             | functional  |                   — | contract, viewport                         | none         |
| tests/unit/clerk-saas-auth.test.js                     | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/clock-timezone.test.js                      | node    | Datas                 | critical    |                   — | contract                                   | none         |
| tests/unit/close-comparison.test.js                    | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/cloud-catalog-service.test.js               | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/cloud-saas-provider.test.js                 | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/cockpit-sidebar-view-model.test.js          | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/cognitive-profile.test.js                   | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/combined-exam-impact.test.js                | node    | Inteligência da prova | functional  |                   — | contract                                   | none         |
| tests/unit/composite-score-projection.test.js          | node    | Trajetória            | functional  |                   — | contract                                   | none         |
| tests/unit/consolidated-signal-contract.test.js        | node    | Datas                 | critical    |                   — | contract                                   | none         |
| tests/unit/consolidated-signals.test.js                | node    | Datas                 | critical    |                   — | contract                                   | none         |
| tests/unit/critical-vulnerabilities-view-model.test.js | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/crypto-utils.test.js                        | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/csp-headers.test.js                         | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/cutoff-reference.test.js                    | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/daily-execution.test.js                     | node    | Aplicação             | critical    |                   — | contract                                   | none         |
| tests/unit/daily-focus-mode.test.js                    | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/daily-plan-distribution.test.js             | node    | Planejamento          | functional  |                   — | contract                                   | none         |
| tests/unit/daily-session-reconciliation.test.js        | node    | Sessões               | critical    |                   — | contract                                   | none         |
| tests/unit/dashboard-components.test.js                | node    | Aplicação             | functional  |                   — | contract, viewport                         | none         |
| tests/unit/date-utils.test.js                          | node    | Datas                 | critical    |                   — | contract                                   | none         |
| tests/unit/day-reconciliation.test.js                  | node    | Aplicação             | critical    |                   — | contract                                   | none         |
| tests/unit/decision-coherence-debug-renderer.test.js   | node    | Aplicação             | critical    |                   — | contract                                   | none         |
| tests/unit/decision-coherence-report.test.js           | node    | Aplicação             | critical    |                   — | contract                                   | none         |
| tests/unit/decision-coherence-scenarios.test.js        | node    | Aplicação             | critical    |                   — | contract                                   | none         |
| tests/unit/delegated-actions-registry.test.js          | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/delegated-actions.test.js                   | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/delegated-events-controller.test.js         | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/demo-adherence.test.js                      | node    | Aderência             | critical    |                   — | contract, demo                             | none         |
| tests/unit/demo-coherence.test.js                      | node    | Demo                  | critical    |                   — | contract, demo                             | none         |
| tests/unit/demo-controller.test.js                     | node    | Demo                  | functional  |                   — | contract                                   | none         |
| tests/unit/demo-intelligence-scenarios.test.js         | node    | Demo                  | functional  |                   — | contract, demo                             | none         |
| tests/unit/demo-mode.test.js                           | node    | Demo                  | functional  |                   — | contract, demo                             | none         |
| tests/unit/demo-notebook.test.js                       | node    | Demo                  | functional  |                   — | contract, demo                             | none         |
| tests/unit/demo-realism.test.js                        | node    | Demo                  | functional  |                   — | contract, demo                             | none         |
| tests/unit/demo-scenario-v2.test.js                    | node    | Demo                  | functional  |                   — | contract, demo                             | none         |
| tests/unit/demo-sustainability.test.js                 | node    | Sustentabilidade      | functional  |                   — | contract, demo                             | none         |
| tests/unit/density-preference.test.js                  | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/diagnosis-center.test.js                    | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/diagnosis-groups.test.js                    | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/diagnostic-engines-calibration.test.js      | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/diagnostics-tab-controller.test.js          | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/edge-request-validation.test.js             | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/editable-collection-controller.test.js      | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/ensure-state-defaults-collapsed.test.js     | node    | Estado                | critical    |                   — | contract                                   | none         |
| tests/unit/entitlements.test.js                        | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/error-analysis.test.js                      | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/error-boundary-controller.test.js           | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/error-flashcards-persistence.test.js        | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/error-notebook-controller.test.js           | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/error-notebook-engine.test.js               | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/error-notebook-integration.test.js          | node    | Aplicação             | functional  |                   — | contract, integration                      | none         |
| tests/unit/error-notebook-view.test.js                 | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/error-notebook-warmup.test.js               | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/essay-and-pre-edital.test.js                | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/essay-cebraspe-and-technical.test.js        | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/essential-mode.test.js                      | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/evidence-badge.test.js                      | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/evidence-quality.test.js                    | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/evidence-scope-migration.test.js            | node    | Aplicação             | critical    |                   — | contract                                   | none         |
| tests/unit/exam-balance-policy.test.js                 | node    | Inteligência da prova | functional  |                   — | contract                                   | none         |
| tests/unit/exam-count-import.test.js                   | node    | Inteligência da prova | critical    |                   — | contract                                   | none         |
| tests/unit/exam-cutoff-scores.test.js                  | node    | Inteligência da prova | functional  |                   — | contract                                   | none         |
| tests/unit/exam-cutoff.test.js                         | node    | Inteligência da prova | functional  |                   — | contract                                   | none         |
| tests/unit/exam-evidence-scope.test.js                 | node    | Inteligência da prova | critical    |                   — | contract                                   | none         |
| tests/unit/exam-fit-analysis.test.js                   | node    | Inteligência da prova | functional  |                   — | contract                                   | none         |
| tests/unit/exam-import-feature.test.js                 | node    | Inteligência da prova | critical    |                   — | contract                                   | none         |
| tests/unit/exam-import-modal-controller.test.js        | node    | Inteligência da prova | critical    |                   — | contract                                   | none         |
| tests/unit/exam-import-renderer.test.js                | node    | Inteligência da prova | critical    |                   — | contract                                   | none         |
| tests/unit/exam-import-service.test.js                 | node    | Inteligência da prova | critical    |                   — | contract                                   | none         |
| tests/unit/exam-intelligence-model.test.js             | node    | Inteligência da prova | functional  |                   — | contract                                   | none         |
| tests/unit/exam-intelligence-stress.test.js            | node    | Inteligência da prova | functional  |                   — | contract                                   | none         |
| tests/unit/exam-intelligence-system.test.js            | node    | Inteligência da prova | functional  |                   — | contract                                   | none         |
| tests/unit/exam-mastery-matrix.test.js                 | node    | Inteligência da prova | functional  |                   — | contract                                   | none         |
| tests/unit/exam-matrix-controller.test.js              | node    | Inteligência da prova | functional  |                   — | contract                                   | none         |
| tests/unit/exam-matrix.test.js                         | node    | Inteligência da prova | functional  |                   — | contract                                   | none         |
| tests/unit/exam-planning-integration.test.js           | node    | Inteligência da prova | critical    |                   — | contract, integration                      | none         |
| tests/unit/exam-profiles-panel.test.js                 | node    | Inteligência da prova | functional  |                   — | contract                                   | none         |
| tests/unit/exam-profiles-sync.test.js                  | node    | Inteligência da prova | functional  |                   — | contract                                   | none         |
| tests/unit/exam-report-weekly-focus.test.js            | node    | Inteligência da prova | functional  |                   — | contract                                   | none         |
| tests/unit/exam-scope-transition.test.js               | node    | Inteligência da prova | critical    |                   — | contract                                   | none         |
| tests/unit/exam-scope.test.js                          | node    | Inteligência da prova | critical    |                   — | contract                                   | none         |
| tests/unit/exam-today-signals.test.js                  | node    | Inteligência da prova | functional  |                   — | contract                                   | none         |
| tests/unit/exam-week-rituals.test.js                   | node    | Inteligência da prova | functional  |                   — | contract                                   | none         |
| tests/unit/execution-contract.test.js                  | node    | Aplicação             | critical    |                   — | contract                                   | none         |
| tests/unit/executive-summary.test.js                   | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/experience-cutoff-essay.test.js             | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/export-reminder.test.js                     | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/filter-panel.test.js                        | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/final-stretch-policy.test.js                | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/first-access-detector.test.js               | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/first-access-modal-controller.test.js       | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/first-access-modal.test.js                  | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/first-activity-date.test.js                 | node    | Datas                 | critical    |                   — | contract                                   | none         |
| tests/unit/five-features-master-plan.test.js           | node    | Planejamento          | functional  |                   — | contract                                   | none         |
| tests/unit/focus-energy-analytics.test.js              | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/focus-shift.test.js                         | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/format-duration.test.js                     | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/format-number.test.js                       | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/fresh-vs-retry-metrics.test.js              | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/goal-service.test.js                        | node    | Metas                 | functional  |                   — | contract                                   | none         |
| tests/unit/goals-components.test.js                    | node    | Metas                 | functional  |                   — | contract                                   | none         |
| tests/unit/goals-renderer.test.js                      | node    | Metas                 | functional  |                   — | contract                                   | none         |
| tests/unit/guided-first-run.test.js                    | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/guided-study-service.test.js                | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/header-view-model.test.js                   | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/heatmap.test.js                             | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/help-center.test.js                         | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/help-controller.test.js                     | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/help-evidence-simulator.test.js             | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/help-feedback.test.js                       | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/help-retention-simulator.test.js            | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/help-topic-card.test.js                     | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/help-topic-metadata.test.js                 | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/historical-adherence-integrity.test.js      | node    | Aderência             | critical    |                   — | contract                                   | none         |
| tests/unit/history-lists-render.test.js                | node    | Aplicação             | critical    |                   — | contract                                   | none         |
| tests/unit/id-injection.test.js                        | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/idle-timer-guardian.test.js                 | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/import-exam-json.test.js                    | node    | Inteligência da prova | critical    |                   — | contract                                   | none         |
| tests/unit/incidence-quadrants-paging.test.js          | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/intelligence-integration.test.js            | node    | Aplicação             | functional  |                   — | contract, integration                      | none         |
| tests/unit/intelligent-alerts.test.js                  | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/keyboard-shortcuts.test.js                  | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/law-notebook.test.js                        | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/law-ranges-and-jurisprudence.test.js        | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/law-recency.test.js                         | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/ledger-line.test.js                         | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/legal-compliance.test.js                    | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/list-components.test.js                     | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/list-modes.test.js                          | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/load-persisted-state.test.js                | node    | Estado                | critical    |                   — | contract                                   | none         |
| tests/unit/local-usage-telemetry.test.js               | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/master-renderer.test.js                     | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/mixed-review-batch.test.js                  | node    | Revisões              | functional  |                   — | contract                                   | none         |
| tests/unit/modal-dialogs.test.js                       | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/motivation.test.js                          | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/multidimensional-radar.test.js              | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/navigation-controller.test.js               | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/next-action-card.test.js                    | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/no-emojis.test.js                           | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/onboarding-modal-controller.test.js         | node    | Onboarding            | functional  |                   — | contract, viewport                         | none         |
| tests/unit/onboarding-renderer.test.js                 | node    | Onboarding            | functional  |                   — | contract                                   | none         |
| tests/unit/onboarding-view-model.test.js               | node    | Onboarding            | functional  |                   — | contract                                   | none         |
| tests/unit/onda1-modals.test.js                        | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/onda2-primitives-integration.test.js        | node    | Aplicação             | functional  |                   — | contract, integration                      | none         |
| tests/unit/onda3-primitives-integration.test.js        | node    | Aplicação             | functional  |                   — | contract, integration                      | none         |
| tests/unit/onda4-modals-and-css.test.js                | node    | Aplicação             | functional  |                   — | contract, viewport                         | none         |
| tests/unit/opportunity-cost-analytics.test.js          | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/optional-modules.test.js                    | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/overview-view-model.test.js                 | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/packages-3-5.test.js                        | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/performance-accuracy-delta.test.js          | node    | Desempenho            | functional  |                   — | contract                                   | none         |
| tests/unit/performance-analytics-controller.test.js    | node    | Desempenho            | functional  |                   — | contract                                   | none         |
| tests/unit/performance-charts.test.js                  | node    | Desempenho            | functional  |                   — | contract                                   | none         |
| tests/unit/performance-executive-summary.test.js       | node    | Desempenho            | functional  |                   — | contract                                   | none         |
| tests/unit/performance-forecast.test.js                | node    | Desempenho            | functional  |                   — | contract                                   | none         |
| tests/unit/performance-route.test.js                   | node    | Desempenho            | functional  |                   — | contract                                   | none         |
| tests/unit/performance-subject-comparison-plan.test.js | node    | Planejamento          | functional  |                   — | contract                                   | none         |
| tests/unit/performance-tab-controller.test.js          | node    | Desempenho            | functional  |                   — | contract                                   | none         |
| tests/unit/performance-trend-view-model.test.js        | node    | Desempenho            | functional  |                   — | contract                                   | none         |
| tests/unit/period-comparison-insights.test.js          | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/persistent-storage.test.js                  | node    | Persistência          | critical    |                   — | contract                                   | none         |
| tests/unit/phase-strategy.test.js                      | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/pip-timer-controller.test.js                | node    | Aplicação             | functional  |                   — | contract, viewport                         | none         |
| tests/unit/plan-execution-snapshot.test.js             | node    | Planejamento          | critical    |                   — | contract                                   | none         |
| tests/unit/plan-scope-tags.test.js                     | node    | Planejamento          | critical    |                   — | contract                                   | none         |
| tests/unit/plan-swap.test.js                           | node    | Planejamento          | functional  |                   — | contract                                   | none         |
| tests/unit/planning-repository.test.js                 | node    | Planejamento          | critical    |                   — | contract                                   | none         |
| tests/unit/planning-services.test.js                   | node    | Planejamento          | critical    |                   — | contract                                   | none         |
| tests/unit/planning-subtabs.test.js                    | node    | Planejamento          | critical    |                   — | contract                                   | none         |
| tests/unit/planning-sustainability.test.js             | node    | Sustentabilidade      | critical    |                   — | contract                                   | none         |
| tests/unit/planning-visual-charts.test.js              | node    | Planejamento          | critical    |                   — | contract                                   | none         |
| tests/unit/plateau-detector-view-model.test.js         | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/plateau-detector.test.js                    | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/post-edital-diff-and-fgv-parser.test.js     | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/post-exam.test.js                           | node    | Inteligência da prova | functional  |                   — | contract                                   | none         |
| tests/unit/post-simulation-replan.test.js              | node    | Planejamento          | critical    |                   — | contract                                   | none         |
| tests/unit/practice-link-generator.test.js             | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/practice-visual-charts.test.js              | node    | Visual                | visual      |                   — | contract                                   | none         |
| tests/unit/preact-mount.test.js                        | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/preparation-reading.test.js                 | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/preparation-signals.test.js                 | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/priority-history.test.js                    | node    | Aplicação             | critical    |                   — | contract                                   | none         |
| tests/unit/priority-view-model.test.js                 | node    | Aplicação             | critical    |                   — | contract                                   | none         |
| tests/unit/product-consolidation.test.js               | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/progressive-list.test.js                    | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/projection-calibration-history.test.js      | node    | Trajetória            | critical    |                   — | contract                                   | none         |
| tests/unit/projection-context.test.js                  | node    | Trajetória            | functional  |                   — | contract                                   | none         |
| tests/unit/projection-scenarios.test.js                | node    | Trajetória            | functional  |                   — | contract                                   | none         |
| tests/unit/projection-ux-simulator.test.js             | node    | Trajetória            | functional  |                   — | contract                                   | none         |
| tests/unit/question-analytics-controller.test.js       | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/question-blank.test.js                      | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/question-import-normalizer.test.js          | node    | Aplicação             | critical    |                   — | contract                                   | none         |
| tests/unit/question-import-service.test.js             | node    | Aplicação             | critical    |                   — | contract                                   | none         |
| tests/unit/question-weak-topics.test.js                | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/questions-components.test.js                | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/questions-tab-controller.test.js            | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/quick-question-parser.test.js               | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/raw-syllabus-parser.test.js                 | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/real-week-banner.test.js                    | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/recommend-study.test.js                     | node    | Recomendações         | functional  |                   — | contract                                   | none         |
| tests/unit/recommendation-action.test.js               | node    | Recomendações         | functional  |                   — | contract                                   | none         |
| tests/unit/recommendation-calibration.test.js          | node    | Recomendações         | functional  |                   — | contract                                   | none         |
| tests/unit/recommendation-controller.test.js           | node    | Recomendações         | functional  |                   — | contract                                   | none         |
| tests/unit/recommendation-feedback.test.js             | node    | Recomendações         | functional  |                   — | contract                                   | none         |
| tests/unit/recommendation-followup.test.js             | node    | Recomendações         | functional  |                   — | contract                                   | none         |
| tests/unit/recommendation-outcome-view-model.test.js   | node    | Recomendações         | functional  |                   — | contract                                   | none         |
| tests/unit/recommendation-outcome.test.js              | node    | Recomendações         | functional  |                   — | contract                                   | none         |
| tests/unit/recommendations-controller.test.js          | node    | Recomendações         | functional  |                   — | contract                                   | none         |
| tests/unit/record-service.test.js                      | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/recovery-dense-scenarios.test.js            | node    | Recuperação           | critical    |                   — | contract, demo                             | none         |
| tests/unit/recovery-mission-controller.test.js         | node    | Recuperação           | critical    |                   — | contract                                   | none         |
| tests/unit/recovery-mission-engine.test.js             | node    | Recuperação           | critical    |                   — | contract                                   | none         |
| tests/unit/recovery-mission-modal.test.js              | node    | Recuperação           | critical    |                   — | contract                                   | none         |
| tests/unit/recovery-plan.test.js                       | node    | Recuperação           | critical    |                   — | contract, demo                             | none         |
| tests/unit/recovery-renderer.test.js                   | node    | Recuperação           | critical    |                   — | contract                                   | none         |
| tests/unit/recovery-transaction.test.js                | node    | Recuperação           | critical    |                   — | contract                                   | none         |
| tests/unit/release-intelligence.test.js                | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/remembered-sections.test.js                 | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/remote-sync-controller.test.js              | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/remote-sync-provider.test.js                | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/replan-controller.test.js                   | node    | Planejamento          | critical    |                   — | contract                                   | none         |
| tests/unit/replan-renderer.test.js                     | node    | Planejamento          | critical    |                   — | contract                                   | none         |
| tests/unit/replan-study.test.js                        | node    | Planejamento          | critical    |                   — | contract                                   | none         |
| tests/unit/report-controller.test.js                   | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/result-goals-and-period-comparison.test.js  | node    | Metas                 | functional  |                   — | contract                                   | none         |
| tests/unit/review-health.test.js                       | node    | Revisões              | functional  |                   — | contract                                   | none         |
| tests/unit/review-load.test.js                         | node    | Revisões              | functional  |                   — | contract                                   | none         |
| tests/unit/review-practice.test.js                     | node    | Revisões              | functional  |                   — | contract                                   | none         |
| tests/unit/review-queue-summary.test.js                | node    | Revisões              | functional  |                   — | contract                                   | none         |
| tests/unit/review-redistribution.test.js               | node    | Revisões              | functional  |                   — | contract                                   | none         |
| tests/unit/review-reminder.test.js                     | node    | Revisões              | functional  |                   — | contract                                   | none         |
| tests/unit/review-service.test.js                      | node    | Revisões              | functional  |                   — | contract                                   | none         |
| tests/unit/review-view-model.test.js                   | node    | Revisões              | functional  |                   — | contract                                   | none         |
| tests/unit/reviews-calendar-components.test.js         | node    | Revisões              | functional  |                   — | contract                                   | none         |
| tests/unit/reviews-long-horizon.test.js                | node    | Revisões              | functional  |                   — | contract                                   | none         |
| tests/unit/reviews-tab-controller.test.js              | node    | Revisões              | functional  |                   — | contract                                   | none         |
| tests/unit/reviews.test.js                             | node    | Revisões              | functional  |                   — | contract                                   | none         |
| tests/unit/rhythm-burnup.test.js                       | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/rhythm-estimator.test.js                    | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/rhythm-goal-warning.test.js                 | node    | Metas                 | functional  |                   — | contract                                   | none         |
| tests/unit/risk-score.test.js                          | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/routine-sustainability.test.js              | node    | Sustentabilidade      | functional  |                   — | contract                                   | none         |
| tests/unit/row-action-names.test.js                    | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/schema-migration-v37.test.js                | node    | Aplicação             | critical    |                   — | contract                                   | none         |
| tests/unit/schema-migration-v38.test.js                | node    | Aplicação             | critical    |                   — | contract                                   | none         |
| tests/unit/schema-v36-migration.test.js                | node    | Aplicação             | critical    |                   — | contract                                   | none         |
| tests/unit/scroll-behavior.test.js                     | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/search-controller.test.js                   | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/session-history-controller.test.js          | node    | Sessões               | critical    |                   — | contract                                   | none         |
| tests/unit/session-history.test.js                     | node    | Sessões               | critical    |                   — | contract                                   | none         |
| tests/unit/session-modal-controller.test.js            | node    | Sessões               | functional  |                   — | contract                                   | none         |
| tests/unit/session-result.test.js                      | node    | Sessões               | functional  |                   — | contract                                   | none         |
| tests/unit/session-service.test.js                     | node    | Sessões               | functional  |                   — | contract                                   | none         |
| tests/unit/shell-ui-controller.test.js                 | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/shift-energy-view-model.test.js             | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/simulated-remediation-modal.test.js         | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/simulated-remediation-quick-wins.test.js    | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/simulated-remediation.test.js               | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/simulation-pace-guess-aggregate.test.js     | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/simulation-score.test.js                    | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/simulation-weighted-and-blocks.test.js      | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/simulations-tab-controller.test.js          | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/sleep-log.test.js                           | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/snapshot-exam-profile.test.js               | node    | Inteligência da prova | critical    |                   — | contract                                   | none         |
| tests/unit/split-question-goal.test.js                 | node    | Metas                 | functional  |                   — | contract                                   | none         |
| tests/unit/stability-phase-comparison.test.js          | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/starter-packs.test.js                       | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/state-boundaries.test.js                    | node    | Estado                | critical    |                   — | contract                                   | none         |
| tests/unit/state-migrations.test.js                    | node    | Estado                | critical    |                   — | contract                                   | none         |
| tests/unit/state-undo.test.js                          | node    | Estado                | critical    |                   — | contract                                   | none         |
| tests/unit/storage-manager.test.js                     | node    | Persistência          | critical    |                   — | contract                                   | none         |
| tests/unit/storage-services.test.js                    | node    | Persistência          | critical    |                   — | contract                                   | none         |
| tests/unit/strategic-achievements.test.js              | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/strategic-cycle-fixture.test.js             | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/strategic-focus-history.test.js             | node    | Aplicação             | critical    |                   — | contract                                   | none         |
| tests/unit/strategic-report.test.js                    | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/strategic-state.test.js                     | node    | Estado                | critical    |                   — | contract                                   | none         |
| tests/unit/strategic-timeline.test.js                  | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/strategy-config.test.js                     | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/structured-content-import.test.js           | node    | Aplicação             | critical    |                   — | contract                                   | none         |
| tests/unit/study-cycle-engine.test.js                  | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/study-day-count.test.js                     | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/study-material.test.js                      | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/study-plan-builder-controller.test.js       | node    | Planejamento          | functional  |                   — | contract                                   | none         |
| tests/unit/study-plan.test.js                          | node    | Planejamento          | functional  |                   — | contract                                   | none         |
| tests/unit/study-recommendation-controller.test.js     | node    | Recomendações         | functional  |                   — | contract                                   | none         |
| tests/unit/study-session.test.js                       | node    | Sessões               | functional  |                   — | contract                                   | none         |
| tests/unit/study-strategy.test.js                      | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/study-streak.test.js                        | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/study-timer-view-controller.test.js         | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/studytrack-3-2-analytics.test.js            | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/studytrack32-view-model.test.js             | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/subject-accuracy-target.test.js             | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/subject-color.test.js                       | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/subject-error-metrics.test.js               | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/subject-service.test.js                     | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/subject-target-editor-controller.test.js    | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/subjects-components.test.js                 | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/subjects-tab-controller.test.js             | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/sustainability-insights.test.js             | node    | Sustentabilidade      | functional  |                   — | contract                                   | none         |
| tests/unit/syllabus-health-view-model.test.js          | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/syllabus-triage.test.js                     | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/tab-router.test.js                          | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/test-impact-selection.test.js               | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/timer-controller.test.js                    | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/timer-coordinator.test.js                   | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/timer-ui-controller.test.js                 | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/today-components.test.js                    | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/today-review-load.test.js                   | node    | Revisões              | functional  |                   — | contract                                   | none         |
| tests/unit/today-subtabs.test.js                       | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/today-tab-controller.test.js                | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/today-view-model.test.js                    | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/topic-analytics-view.test.js                | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/topic-bookmark.test.js                      | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/topic-canonical-identity.test.js            | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/topic-exam-profile.test.js                  | node    | Inteligência da prova | functional  |                   — | contract                                   | none         |
| tests/unit/topic-history-service.test.js               | node    | Aplicação             | critical    |                   — | contract                                   | none         |
| tests/unit/topic-incidence.test.js                     | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/topic-intelligence.test.js                  | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/topic-mastery-calibration.test.js           | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/topic-performance.test.js                   | node    | Desempenho            | functional  |                   — | contract                                   | none         |
| tests/unit/topic-signals.test.js                       | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/topic-strategy-controller.test.js           | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/topic-strategy-editor-view.test.js          | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/topic-strategy-renderer.test.js             | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/topic-strategy.test.js                      | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/typing-any-ratchet.test.js                  | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/ui-presentation.test.js                     | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/ui-primitives-astryx.test.js                | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/ui-primitives-composed.test.js              | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/ui-primitives.test.js                       | node    | Aplicação             | functional  |                   — | contract, viewport                         | none         |
| tests/unit/utils.test.js                               | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/validated-exam-impact.test.js               | node    | Inteligência da prova | critical    |                   — | contract                                   | none         |
| tests/unit/verticalized-syllabus-view.test.js          | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/visual-charts-analytics.test.js             | node    | Visual                | visual      |                   — | contract                                   | none         |
| tests/unit/visual-consistency-renderers.test.js        | node    | Visual                | visual      |                   — | contract                                   | none         |
| tests/unit/vocabulary.test.js                          | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/volatile-mastery-view-model.test.js         | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/volatile-mastery.test.js                    | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/week-reconciliation-summary.test.js         | node    | Aplicação             | critical    |                   — | contract                                   | none         |
| tests/unit/week-reconciliation.test.js                 | node    | Aplicação             | critical    |                   — | contract                                   | none         |
| tests/unit/week-summary.test.js                        | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/weekly-adherence.test.js                    | node    | Aderência             | critical    |                   — | contract                                   | none         |
| tests/unit/weekly-availability.test.js                 | node    | Aplicação             | critical    |                   — | contract                                   | none         |
| tests/unit/weekly-close-actions.test.js                | node    | Fechamento            | functional  |                   — | contract                                   | none         |
| tests/unit/weekly-close-adherence.test.js              | node    | Aderência             | critical    |                   — | contract                                   | none         |
| tests/unit/weekly-close-controller.test.js             | node    | Fechamento            | functional  |                   — | contract                                   | none         |
| tests/unit/weekly-close-modal-controller.test.js       | node    | Fechamento            | functional  |                   — | contract                                   | none         |
| tests/unit/weekly-close-priorities-stale.test.js       | node    | Fechamento            | functional  |                   — | contract                                   | none         |
| tests/unit/weekly-close-record-renderer.test.js        | node    | Fechamento            | functional  |                   — | contract                                   | none         |
| tests/unit/weekly-close-snapshot.test.js               | node    | Fechamento            | critical    |                   — | contract                                   | none         |
| tests/unit/weekly-close-trend-renderer.test.js         | node    | Fechamento            | functional  |                   — | contract                                   | none         |
| tests/unit/weekly-history-series-renderer.test.js      | node    | Aplicação             | critical    |                   — | contract                                   | none         |
| tests/unit/weekly-performance-brief.test.js            | node    | Desempenho            | functional  |                   — | contract                                   | none         |
| tests/unit/weighted-topic-performance.test.js          | node    | Desempenho            | functional  |                   — | contract                                   | none         |
| tests/unit/what-if-modal-components.test.js            | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/what-if-simulator.test.js                   | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/window-badge.test.js                        | node    | Aplicação             | functional  |                   — | contract                                   | none         |
| tests/unit/wire-dependencies.test.js                   | node    | Aplicação             | functional  |                   — | contract, demo                             | none         |
| tests/unit/xss-escape.test.js                          | node    | Aplicação             | functional  |                   — | contract                                   | none         |

## Sobreposições a investigar

| Família                                                                             | Responsabilidades a separar                                             | Decisão inicial                          |
| ----------------------------------------------------------------------------------- | ----------------------------------------------------------------------- | ---------------------------------------- |
| recovery-transaction / recovery-plan / achievement-projection / recovery-preview-ux | Invariantes e atomicidade; confirmação e aplicação; apresentação mobile | Preservar, separar jornada de matriz     |
| adherence-model / weekly-adherence / adherence / planning-sustainability            | Cálculo; integração do fechamento; navegação e leitura                  | Preservar contratos, selecionar jornadas |
| responsive / final-visual-polish / visual-density / refinement-visual               | Overflow global; densidade da Demo; comparação de pixels                | Matriz extensa candidata a Full          |
| strategic-cycle / study-action-cycle / daily-execution / sessions                   | Ciclo estratégico; entrada da ação; registro e vínculo                  | Rever sobreposição sem apagar jornadas   |
| legacy-backup / backup-schema24-cycle / testes de estado                            | Migrações; ciclo de exportação/restauração; normalização                | Preservar proteção de integridade        |

Nenhum teste foi removido. Sem prova de redundância exata, as famílias acima são candidatas à revisão, não classificações REMOVE. Alguns screenshots são condicionados a Windows e não comparam pixels no CI Ubuntu; inventariar baselines Linux antes de afirmar proteção visual remota.
