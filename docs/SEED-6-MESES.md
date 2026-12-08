# Massa de Teste Realista (6+ Meses de Uso)

O script [`scripts/seed-6-months.mjs`](../scripts/seed-6-months.mjs) gera um backup JSON completo e validado representando **190 dias (~6,3 meses / 27 semanas)** de preparação contínua de um usuário analítico em concursos bancários, pronto para importação na interface do Extrato de Estudos.

## Como executar

```bash
# Gera o arquivo padrão em .tmp/backup-6-meses.json com data-base em America/Sao_Paulo
npm run seed:6m

# Opções personalizadas
node scripts/seed-6-months.mjs --out .tmp/meu-backup.json --today 2026-12-07
node scripts/seed-6-months.mjs --help
```

## O que é gerado (Schema v39)

| Coleção / Recurso | Volume gerado | Observações |
| :--- | :--- | :--- |
| **Janela temporal** | `190` dias (`~27` semanas) | Cinco fases de preparação cobrindo todo o ciclo |
| **Disciplinas / Tópicos** | `17` / `305` | Edital multi-prova (`BB-ESCRITURARIO`, `CAIXA-TBN`, comuns) e `3` bookmarks de ponto de parada |
| **Sessões de estudo** | `320` sessões | Distribuição por turno, pausas líquidas e progresso acumulado |
| **Questões registradas** | `3.600` questões (`128` lotes) | Variedade de bancas, tempo gasto, acertos e erros categorizados |
| **Simulados / Redações** | `14` simulados / `12` redações | Com detalhamento por disciplina e evolução de notas |
| **Ciclo semanal** | `24` fechamentos / `24` recomendações | Retratos semanais, retratos de Prontidão (`seed-6m-readiness-*`) e histórico de metas |
| **Revisões e Caderno de Erros** | `75` revisões / `17` flashcards | Fila vencida, em dia e cards com pegadinhas da banca |
| **Rotina e cadernos** | `90` registros de sono / `16` entradas no diário / `3` leis / `3` jurisprudências | Cobertura dos módulos complementares |

O backup passa automaticamente por [`validateBackupData`](../src/storage/backup-validator.ts) antes de ser gravado em disco e serializado com [`serializeBackup`](../src/storage/backup-service.ts).

## Como carregar no app

1. Inicie a aplicação (`npm run serve` e acesse `/app`).
2. Abra **Dados** no cabeçalho (`#openDataManagementHeaderBtn`) → **Restaurar / Importar backup**.
3. Selecione o arquivo `.tmp/backup-6-meses.json` gerado pelo script e confirme **Importar e substituir**.
