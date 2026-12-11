import test from 'node:test';
import assert from 'node:assert/strict';
import { h } from 'preact';
import { render } from 'preact-render-to-string';
import { MentorShareCard } from '../../src/ui/components/MentorShareCard.js';

test('MentorShareCard mostra plural, último acesso, data do resumo e campo do nome do mentor', () => {
  const html = render(
    h(MentorShareCard, {
      links: [
        {
          id: 'l1',
          label: 'Mentor: Carla',
          createdAt: '2026-12-01T10:00:00Z',
          expiresAt: '2026-12-31T10:00:00Z',
          viewCount: 1,
          lastViewedAt: '2026-12-08T10:00:00Z',
          generatedAt: '2026-12-09T10:00:00Z',
        },
      ],
      onCreateLink: async () => ({ ok: true }),
      onRevokeLink: async () => ({ ok: true }),
    })
  );
  assert.match(html, /1 ativo</);
  assert.match(html, /1 acesso · último em 08\/12\/2026 · resumo de 09\/12\/2026/);
  assert.match(html, /Nome do mentor \(opcional\)/);
  assert.doesNotMatch(html, /\(s\)/);
});

test('recado do mentor: o mais novo ainda não lido aparece; lido some até chegar outro', async () => {
  const { latestUnseenMentorNote } = await import('../../src/ui/components/MentorNoteNotice.js');
  const links = [
    { id: 'a', label: 'Prof. Ana', mentorNote: 'Antigo', mentorNoteAt: '2026-12-01T10:00:00Z' },
    {
      id: 'b',
      label: 'Prof. Bia',
      mentorNote: 'Foque em Matemática',
      mentorNoteAt: '2026-12-09T10:00:00Z',
    },
    { id: 'c', label: 'Sem recado', mentorNote: null, mentorNoteAt: null },
  ];
  assert.deepEqual(latestUnseenMentorNote(links, null), {
    linkId: 'b',
    label: 'Prof. Bia',
    note: 'Foque em Matemática',
    noteAt: '2026-12-09T10:00:00Z',
  });
  assert.equal(latestUnseenMentorNote(links, '2026-12-09T10:00:00Z'), null);
  assert.equal(latestUnseenMentorNote([links[2]], null), null);
});

test('recado do mentor: cartão da conta mostra o recado e a página do mentor tem o formulário', async () => {
  const { MentorNoteForm } = await import('../../src/mentor.js');
  const card = render(
    h(MentorShareCard, {
      onCreateLink: async () => ({ ok: true }),
      onRevokeLink: async () => ({ ok: true }),
      links: [
        {
          id: 'b',
          label: 'Prof. Bia',
          createdAt: '2026-12-01T00:00:00Z',
          expiresAt: '2026-12-31T00:00:00Z',
          viewCount: 2,
          lastViewedAt: null,
          mentorNote: 'Foque em Matemática',
          mentorNoteAt: '2026-12-09T10:00:00Z',
        },
      ],
    })
  );
  assert.match(card, /Recado de 09\/12\/2026: “Foque em Matemática”/);
  const form = render(
    h(MentorNoteForm, {
      token: 'x'.repeat(24),
      baseUrl: 'https://example.supabase.co',
      studentName: 'Vitória',
    })
  );
  assert.match(form, /Recado para Vitória/);
  assert.match(form, /maxlength="600"/i);
});

test('MentorShareCard mostra a data de criação e os recados anteriores do mesmo link', () => {
  const html = render(
    h(MentorShareCard, {
      links: [
        {
          id: 'l1',
          label: 'Acompanhamento semanal',
          createdAt: '2026-12-01T10:00:00Z',
          expiresAt: '2026-12-31T10:00:00Z',
          viewCount: 0,
          lastViewedAt: null,
          mentorNote: 'Foque em Português',
          mentorNoteAt: '2026-12-09T10:00:00Z',
          mentorNoteHistory: [
            { note: 'Foque em Português', at: '2026-12-09T10:00:00Z' },
            { note: 'Faça mais questões', at: '2026-12-02T10:00:00Z' },
          ],
        },
      ],
      onCreateLink: async () => ({ ok: true }),
      onRevokeLink: async () => ({ ok: true }),
    })
  );
  assert.match(html, /Criado em 01\/12\/2026 · expira em 31\/12\/2026/);
  assert.match(html, /Ver 1 recado anterior/);
  assert.doesNotMatch(html, /Faça mais questões/, 'a lista abre só ao pedir');
});
