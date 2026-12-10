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
