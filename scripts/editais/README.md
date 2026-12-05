# Adicionar editais ao catálogo

Scripts para levar um edital novo ao catálogo mestre, às páginas `/editais/<id>` e ao catálogo da nuvem.
Tudo roda na raiz do projeto e é idempotente: rodar de novo não duplica nada.

## Fluxo

1. **Texto do edital.** Prefira HTML ou TXT da banca (o Cebraspe publica `.TXT` e `.html` acessíveis, sem palavras partidas).
   Para PDF com texto: `node scripts/editais/pdf-texto.cjs edital.pdf .tmp-editais/edital.txt`.
   A pasta `.tmp-editais/` fica fora do git; outra pasta vai por `EDITAIS_TXT=<pasta>/`.
   PDF escaneado (só imagem) não tem texto: procure outra versão.
   Site que recusa download direto: rode `pdfText` de `lib/pdftext-core.cjs` no próprio navegador, na origem do site.
2. **Script do lote** em `lotes/`, copiando o mais parecido:
   - `pf-2025.mjs`, `inss-tecnico-2022.mjs`, `tse-unificado-2024.mjs`: Cebraspe, "DISCIPLINA: 1 … 2 …".
   - `receita-federal-2022.mjs`: FGV, "Disciplina : conteúdo", com `desplit` para palavras que o PDF partiu.
   - `bb-agente-tecnologia-2022.mjs`: tópicos escritos à mão, reaproveitando tópicos de mesmo nome (`reuseByName`).
3. **Conferir sem gravar:** `node --import ./scripts/ts-resolve-hook.mjs scripts/editais/lotes/<lote>.mjs --dry`
   lista os tópicos por matéria. Ajuste correções de texto e nomes até a lista ficar limpa.
4. **Gravar e registrar:** mesmo comando com `--register`. Grava o catálogo e registra tag (`EXAM_TAGS`),
   rótulo, fonte, selo, preset, opção, página, sitemap, perfil da prova (questões e pesos) e entrada da nuvem.
5. **Migration da nuvem:**
   ```
   node --import ./scripts/ts-resolve-hook.mjs scripts/editais/gerar-migration.mjs \
     supabase/migrations/<AAAAMMDDhhmmss>_<nome>.sql "Descrição do lote" <tag>-<ano> ... [--remover slug-antigo,...]
   ```
   `--remover` apaga modelos antigos que o lote substitui (quem já importou mantém as matérias).
   Quem aplica no banco é a dona do projeto (`npx supabase db push --remote`).
6. **Conferir e fechar:**
   - `node --import ./scripts/ts-resolve-hook.mjs scripts/editais/conferir-contagens.mjs` (nuvem × presets);
   - atualizar contagens em `tests/unit/exam-import-service.test.js`, slugs em `tests/unit/cloud-catalog-service.test.js`
     e um caso em `tests/unit/edital-pages.test.js`;
   - `npm run build`, `npm test` (o orçamento de `exam-catalog.bundle.js` em `bundle-size-budget.test.js` sobe com o catálogo).

## Regras que já custaram caro

- **Tag não pode ser prefixo de outra fonte.** A fonte é `<tag>-<ano>` e as métricas casam por `startsWith`:
  `pf-agente` pegaria `pf-agente-administrativo-2025`, por isso a tag é `pf-agente-policia`.
- **Tag fora de `EXAM_TAGS` = preset vazio.** O catálogo descarta tags desconhecidas; `register` já acrescenta.
- **Disciplina que mistura duas matérias** vira um bloco com várias disciplinas (mapeamento `subset`);
  uma disciplina só vira `direct`.
- **Matéria nova** sai do nome da disciplina (`subjectFor`); para cair numa matéria existente, use `subject: '<id>'`.
- Números do edital (questões, pesos, mínimos) vão no `profile` do lote; a soma tem de bater com o total.
