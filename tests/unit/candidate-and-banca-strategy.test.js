import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CANDIDATE_PROFILE_LIST,
  normalizeCandidateProfile,
  resolveEffectiveExamPhase,
} from '../../src/domain/onboarding/candidate-profile.js';
import {
  suggestBancaRatios,
  normalizeEditableRatios,
} from '../../src/domain/planning/banca-strategy-policy.js';

test('candidate-profile — veterano pula Construção e inicia direto em Consolidação', () => {
  assert.equal(CANDIDATE_PROFILE_LIST.length, 3);
  assert.equal(normalizeCandidateProfile('desconhecido'), 'iniciante');
  assert.equal(resolveEffectiveExamPhase(120, 'iniciante').state, 'construction');
  assert.equal(resolveEffectiveExamPhase(120, 'intermediario').state, 'construction');
  const vet = resolveEffectiveExamPhase(120, 'veterano');
  assert.equal(vet.state, 'consolidation');
  assert.equal('overriddenFrom' in vet ? vet.overriddenFrom : null, 'construction');
  // Em fases finais, veterano não altera a fase da prova
  assert.equal(resolveEffectiveExamPhase(10, 'veterano').state, 'final_stretch');
});

test('banca-strategy-policy — sugere proporções por banca e preserva Reta Final', () => {
  const fcc = suggestBancaRatios({
    banca: 'FCC',
    phaseState: 'construction',
    candidateProfile: 'iniciante',
  });
  assert.equal(fcc.banca, 'FCC');
  // Iniciante na construção: proporção do perfil (45/40/15), sem blocos nem jargão da banca.
  assert.deepEqual(fcc.ratios, { theory: 0.45, questions: 0.4, reviews: 0.15 });
  assert.deepEqual([...fcc.recommendedBlocks], []);
  assert.doesNotMatch(fcc.focusNote, /Lei Seca/);
  // Antes de escolher a data (fase sem data) vale o mesmo: a banca não tira teoria do iniciante.
  assert.equal(
    suggestBancaRatios({ banca: 'Cebraspe', phaseState: 'undated' }).ratios.theory,
    0.45
  );
  assert.equal(fcc.editable, true);
  const fccIntermediario = suggestBancaRatios({
    banca: 'FCC',
    phaseState: 'construction',
    candidateProfile: 'intermediario',
  });
  assert.ok(fccIntermediario.recommendedBlocks.includes('Bloco de Lei Seca'));

  // Na construção, a banca não puxa o Iniciante: ele segue com mais teoria que Veterano.
  const iniciante = suggestBancaRatios({ banca: 'Vunesp', phaseState: 'construction' });
  const veterano = suggestBancaRatios({
    banca: 'Vunesp',
    phaseState: 'construction',
    candidateProfile: 'veterano',
  });
  assert.ok(iniciante.ratios.theory > veterano.ratios.theory);
  const sum = iniciante.ratios.theory + iniciante.ratios.questions + iniciante.ratios.reviews;
  assert.ok(Math.abs(sum - 1) < 0.001);

  const cebraspe = suggestBancaRatios({ banca: 'cebraspe', phaseState: 'consolidation' });
  assert.equal(cebraspe.banca, 'Cebraspe');
  assert.ok(cebraspe.recommendedBlocks.includes('Treino de branco/chute'));

  // Na reta final, o piso de 85% prática/revisão prevalece sobre a sugestão de banca
  const finalStretch = suggestBancaRatios({ banca: 'FCC', phaseState: 'final_stretch' });
  assert.deepEqual(finalStretch.ratios, { theory: 0.15, questions: 0.5, reviews: 0.35 });

  assert.deepEqual(normalizeEditableRatios({ theory: 50, questions: 30, reviews: 20 }), {
    theory: 0.5,
    questions: 0.3,
    reviews: 0.2,
  });
});
