# Documentação

Pontos de entrada na raiz do repositório: [README](../README.md), [ARCHITECTURE](../ARCHITECTURE.md), [AGENTS](../AGENTS.md), [PRODUCT](../PRODUCT.md), [DESIGN](../DESIGN.md), [DESIGN-SYSTEM](../DESIGN-SYSTEM.md) e [SECURITY](../SECURITY.md).

## Vivos (em `docs/`)

- **Pendências e histórico:** [O-QUE-FALTA-IMPLEMENTAR](O-QUE-FALTA-IMPLEMENTAR.md) é a fonte única do que falta; [PLANOS-CONCLUIDOS](PLANOS-CONCLUIDOS.md) guarda o roteiro histórico; [recomendacoes-futuras](recomendacoes-futuras.md) reúne ideias de evolução.
- **Testes:** [TEST-STRATEGY](TEST-STRATEGY.md), [TEST-SUITE-INVENTORY](TEST-SUITE-INVENTORY.md) (lido por `scripts/audit-test-suite.mjs`), [TEST-IMPACT-SELECTION](TEST-IMPACT-SELECTION.md) e [VISUAL-TEST-POLICY](VISUAL-TEST-POLICY.md).
- **Contratos de produto e UX:** [DECISION-EXPERIENCE-CONTRACT](DECISION-EXPERIENCE-CONTRACT.md), [INFORMATION-HIERARCHY-CONTRACT](INFORMATION-HIERARCHY-CONTRACT.md), [INFORMATION-OWNERSHIP](INFORMATION-OWNERSHIP.md), [MICROCOPY-CONTRACT](MICROCOPY-CONTRACT.md), [CADERNO-ERROS-SM2-CONTRATO](CADERNO-ERROS-SM2-CONTRATO.md), [UI-FOUNDATIONS](UI-FOUNDATIONS.md) e [PERFORMANCE-INVENTORY](PERFORMANCE-INVENTORY.md).
- **Critérios de UX e jornada:** [VISUAL-HIERARCHY](VISUAL-HIERARCHY.md), [PRODUCT-JOURNEY-AUDIT](PRODUCT-JOURNEY-AUDIT.md) e [PRODUCT-EXPERIENCE-GATE](PRODUCT-EXPERIENCE-GATE.md).
- **Regras do motor de planejamento e projeção:** [PLANNING-SUSTAINABILITY](PLANNING-SUSTAINABILITY.md), [RECOVERY-EXECUTION](RECOVERY-EXECUTION.md), [PROJECTION-EVIDENCE-CONTRACT](PROJECTION-EVIDENCE-CONTRACT.md), [projecao-atingimento-contrato](projecao-atingimento-contrato.md) e [STRATEGIC-CYCLE](STRATEGIC-CYCLE.md). [PLANO-PENDENCIAS-CRITICA](PLANO-PENDENCIAS-CRITICA.md) segue aqui: em 14/12/2026 os itens 1.1 (busca nos selects), 2.1 (carimbo "DESFEITO") e 2.2 ("Iniciar estudo" no Ctrl+K) ainda não aparecem no código.
- **Demonstração e acessibilidade:** [DEMO-SCENARIO](DEMO-SCENARIO.md) e [ROTEIRO-AUDITORIA-NVDA](ROTEIRO-AUDITORIA-NVDA.md).
- **SaaS:** [PLANO-TRANSFORMACAO-SAAS](PLANO-TRANSFORMACAO-SAAS.md) (arquitetura e fases construídas), [PLANO-PUBLICACAO-SAAS](PLANO-PUBLICACAO-SAAS.md) (o que está publicado), [PLANO-EVOLUCAO-SAAS](PLANO-EVOLUCAO-SAAS.md) (próximos passos, do lançamento ao crescimento) e [PLANO-MELHORIAS-SAAS-FUTURO](PLANO-MELHORIAS-SAAS-FUTURO.md) (melhorias entregues e as próximas alavancas de receita).
- **Pendências de planejamento:** [superpowers/plans/](superpowers/plans/) mantém a auditoria visual (itens de acessibilidade ainda abertos) e o plano de correções de segurança, a conferir contra o [SECURITY-AUDIT](../SECURITY-AUDIT.md).

## Arquivo (`docs/arquivo/`)

Relatórios de fechamento, validações, auditorias e planos de fases já entregues. Servem de histórico e não definem o comportamento atual; para isso valem o código, os testes e os documentos acima.

Entram aqui também os specs de funcionalidades já entregues (importação de questões, sincronização WebDAV e modo sessão) e os planos visuais superados pela auditoria de novembro.
