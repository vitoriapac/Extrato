import { h } from 'preact';
import type { AppState, JurisprudenceRecord, LawRecord, Subject } from '../../../core/types.js';
import { completeLawLap, registerLawReading } from '../../../domain/law-notebook.js';
import { registerJurisprudenceReading } from '../../../domain/jurisprudence-notebook.js';
import { mountPreact } from '../../preact-mount.js';
import { runUndoable } from '../../undoable.js';
import { LawNotebookCard } from './LawNotebookCard.js';
import { JurisprudenceNotebookCard } from './JurisprudenceNotebookCard.js';

export interface LegalNotebooksContext {
  state: AppState;
  document: Document;
  persistAndRender: () => void;
  showToast: (message: string) => void;
}

/** Cadernos de leis e de jurisprudência (subabas de Disciplinas). */
export function createLegalNotebooksController(
  ctx: LegalNotebooksContext,
  {
    uid,
    todayISO,
    nowISO,
  }: { uid: (prefix: string) => string; todayISO: () => string; nowISO: () => string }
) {
  function updateLaw(id: string, change: (law: LawRecord) => LawRecord, message: string): void {
    const laws: LawRecord[] = ctx.state.lawNotebook || [];
    const index = laws.findIndex(law => law.id === id);
    if (index < 0) return;
    laws[index] = change(laws[index]);
    ctx.persistAndRender();
    ctx.showToast(message);
  }

  function renderLawNotebook(): void {
    const mount = ctx.document.getElementById('lawNotebookMount');
    if (!mount) return;
    if (!Array.isArray(ctx.state.lawNotebook)) ctx.state.lawNotebook = [];
    mountPreact(
      h(LawNotebookCard, {
        laws: ctx.state.lawNotebook,
        subjects: (ctx.state.subjects || [])
          .filter((subject: Subject) => !subject.archived)
          .map((subject: Subject) => ({ id: subject.id, name: subject.name })),
        today: todayISO(),
        onAdd: input => {
          ctx.state.lawNotebook!.push({
            id: uid('law'),
            ...input,
            currentArticle: 0,
            laps: 0,
            lastReadAt: null,
            lapCompletedAt: null,
            createdAt: nowISO(),
          });
          ctx.persistAndRender();
          ctx.showToast('Lei adicionada ao caderno.');
        },
        onRead: (id, article) =>
          updateLaw(id, law => registerLawReading(law, article, todayISO()), 'Leitura registrada.'),
        onCompleteLap: id =>
          updateLaw(id, law => completeLawLap(law, todayISO()), 'Volta concluída.'),
        onDelete: id => {
          const law = ctx.state.lawNotebook!.find((item: LawRecord) => item.id === id);
          runUndoable(`Lei "${law?.name || ''}" excluída.`, () => {
            ctx.state.lawNotebook = ctx.state.lawNotebook!.filter(
              (item: LawRecord) => item.id !== id
            );
          });
        },
      }),
      mount
    );
  }

  function renderJurisprudenceNotebook(): void {
    const mount = ctx.document.getElementById('jurisprudenceNotebookMount');
    if (!mount) return;
    if (!Array.isArray(ctx.state.jurisprudenceNotebook)) {
      ctx.state.jurisprudenceNotebook = [];
    }
    const list: JurisprudenceRecord[] = ctx.state.jurisprudenceNotebook;
    mountPreact(
      h(JurisprudenceNotebookCard, {
        records: list,
        subjects: (ctx.state.subjects || [])
          .filter((subject: Subject) => !subject.archived)
          .map((subject: Subject) => ({ id: subject.id, name: subject.name })),
        today: todayISO(),
        onAdd: entry => {
          ctx.state.jurisprudenceNotebook!.push({
            id: uid('juris'),
            ...entry,
            topicId: null,
            laps: 0,
            lastReadAt: null,
            nextReviewDate: null,
            createdAt: nowISO(),
          });
          ctx.persistAndRender();
          ctx.showToast('Julgado adicionado ao caderno de jurisprudência.');
        },
        onReview: id => {
          const idx = ctx.state.jurisprudenceNotebook!.findIndex(
            (item: JurisprudenceRecord) => item.id === id
          );
          if (idx < 0) return;
          ctx.state.jurisprudenceNotebook![idx] = registerJurisprudenceReading(
            ctx.state.jurisprudenceNotebook![idx],
            todayISO()
          );
          ctx.persistAndRender();
          ctx.showToast('Revisão de jurisprudência registrada.');
        },
        onDelete: id => {
          const target = ctx.state.jurisprudenceNotebook!.find(
            (item: JurisprudenceRecord) => item.id === id
          );
          runUndoable(`Julgado "${target?.code || ''}" excluído.`, () => {
            ctx.state.jurisprudenceNotebook = ctx.state.jurisprudenceNotebook!.filter(
              (item: JurisprudenceRecord) => item.id !== id
            );
          });
        },
      }),
      mount
    );
  }

  return { renderLawNotebook, renderJurisprudenceNotebook };
}
