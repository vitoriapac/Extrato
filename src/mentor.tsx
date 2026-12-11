import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { SAAS_PUBLIC_CONFIG } from './config/saas-public-config.js';
import { pluralize } from './core/utils.js';
import {
  formatMentorDuration,
  type SanitizedMentorSnapshot,
} from './domain/mentor/mentor-snapshot.js';

interface MentorPayload {
  label?: string;
  snapshot: SanitizedMentorSnapshot;
  expiresAt?: string;
  mentorNote?: string | null;
  mentorNoteAt?: string | null;
}

export const MENTOR_NOTE_MAX_CHARS = 600;

/** Recado curto do mentor para o aluno; o novo substitui o anterior e aparece no app do aluno. */
export function MentorNoteForm({
  token,
  baseUrl,
  studentName,
  initialNote = '',
  initialNoteAt = null,
}: {
  token: string;
  baseUrl: string;
  studentName: string;
  initialNote?: string | null;
  initialNoteAt?: string | null;
}) {
  const [note, setNote] = useState(initialNote || '');
  const [savedAt, setSavedAt] = useState<string | null>(initialNoteAt);
  const [state, setState] = useState<'idle' | 'saving' | 'error'>('idle');
  const [error, setError] = useState('');

  async function save(event: Event) {
    event.preventDefault();
    setState('saving');
    setError('');
    try {
      const res = await fetch(`${baseUrl}/functions/v1/mentor-snapshot?note=1`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(SAAS_PUBLIC_CONFIG.supabaseAnonKey
            ? { apikey: SAAS_PUBLIC_CONFIG.supabaseAnonKey }
            : {}),
        },
        body: JSON.stringify({ token, note }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        error?: string;
        mentorNoteAt?: string | null;
      };
      if (!res.ok) throw new Error(body.error || 'Não foi possível enviar o recado agora.');
      setSavedAt(body.mentorNoteAt ?? null);
      setState('idle');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível enviar o recado agora.');
      setState('error');
    }
  }

  return (
    <form class="mentor-note" onSubmit={save} aria-labelledby="mentorNoteTitle">
      <h2 id="mentorNoteTitle">Recado para {studentName}</h2>
      <p class="note">
        Aparece no app do aluno até você trocar ou apagar. Um recado por link; o novo substitui o
        anterior.
      </p>
      <label class="mentor-note__label" for="mentorNoteInput">
        Seu recado
      </label>
      <textarea
        id="mentorNoteInput"
        class="mentor-note__input"
        rows={4}
        maxLength={MENTOR_NOTE_MAX_CHARS}
        value={note}
        onInput={event => setNote((event.target as HTMLTextAreaElement).value)}
        placeholder="Ex.: Boa semana em Português. Na próxima, prioriza Matemática Financeira."
      />
      <div class="mentor-note__actions">
        <button type="submit" class="cta-accent" disabled={state === 'saving'}>
          {state === 'saving' ? 'Enviando…' : note.trim() ? 'Enviar recado' : 'Apagar recado'}
        </button>
        <span class="note" role="status">
          {note.length}/{MENTOR_NOTE_MAX_CHARS}
          {savedAt && state === 'idle' ? ` · Recado salvo em ${formatDateBr(savedAt)}` : ''}
        </span>
      </div>
      {error && (
        <p class="mentor-note__error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}

function formatDateBr(iso: string | null | undefined): string {
  if (!iso) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (match) return `${match[3]}/${match[2]}/${match[1]}`;
  return iso;
}

// Dias inteiros entre a geração do resumo e agora (0 = hoje).
function daysSince(iso: string | null | undefined): number {
  const time = iso ? new Date(iso).getTime() : NaN;
  return Number.isNaN(time) ? 0 : Math.max(0, Math.floor((Date.now() - time) / 86_400_000));
}

export function MentorSnapshotView() {
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [payload, setPayload] = useState<MentorPayload | null>(null);

  useEffect(() => {
    const token = new URLSearchParams(window.location.search).get('token')?.trim() || '';
    const baseUrl = String(SAAS_PUBLIC_CONFIG.supabaseUrl || '').replace(/\/+$/, '');
    if (!token || !baseUrl) {
      setStatus('error');
      setErrorMsg('Link de acompanhamento inválido ou incompleto.');
      return;
    }

    let cancelled = false;
    void fetch(`${baseUrl}/functions/v1/mentor-snapshot?token=${encodeURIComponent(token)}`, {
      headers: SAAS_PUBLIC_CONFIG.supabaseAnonKey
        ? { apikey: SAAS_PUBLIC_CONFIG.supabaseAnonKey }
        : undefined,
    })
      .then(async res => {
        const body = (await res.json().catch(() => ({}))) as {
          error?: string;
          label?: string;
          snapshot?: SanitizedMentorSnapshot;
          expiresAt?: string;
          mentorNote?: string | null;
          mentorNoteAt?: string | null;
        };
        if (cancelled) return;
        if (!res.ok || !body.snapshot) {
          setStatus('error');
          setErrorMsg(body.error || 'Este link foi revogado ou expirou.');
          return;
        }
        setPayload({
          label: body.label,
          snapshot: body.snapshot,
          expiresAt: body.expiresAt,
          mentorNote: body.mentorNote ?? null,
          mentorNoteAt: body.mentorNoteAt ?? null,
        });
        setStatus('ready');
      })
      .catch(() => {
        if (cancelled) return;
        setStatus('error');
        setErrorMsg('Não foi possível carregar este acompanhamento agora.');
      });

    return () => {
      cancelled = true;
    };
  }, []);

  if (status === 'loading') {
    return (
      <main class="pub-main">
        <h1>Extrato semanal do aluno</h1>
        <p class="lead">Carregando resumo compartilhado…</p>
      </main>
    );
  }

  if (status === 'error' || !payload) {
    return (
      <main class="pub-main">
        <a class="pub-breadcrumb" href="/">
          ← Conhecer o Extrato de Estudos
        </a>
        <h1>Acompanhamento indisponível</h1>
        <p class="lead">{errorMsg}</p>
        <div class="guide-cta-box">
          <h2>Peça um link novo ao aluno</h2>
          <p>
            O aluno gera outro em Minha conta, no Extrato de Estudos: a ferramenta gratuita em que
            ele organiza revisões, ciclos e simulados.
          </p>
          <div class="guide-actions">
            <a class="cta-accent" href="/">
              Conhecer o Extrato de Estudos
            </a>
          </div>
        </div>
      </main>
    );
  }

  const { snapshot, label, expiresAt } = payload;
  const token = new URLSearchParams(window.location.search).get('token')?.trim() || '';
  const baseUrl = String(SAAS_PUBLIC_CONFIG.supabaseUrl || '').replace(/\/+$/, '');
  const age = daysSince(snapshot.generatedAtIso);

  return (
    <main class="pub-main pub-main--wide">
      <div class="pub-hero">
        <p class="pub-pill">
          <span class="pub-pill-dot" aria-hidden="true" />
          Modo Mentor · Somente leitura · {label || 'Acompanhamento semanal'}
        </p>
        <h1>Progresso de {snapshot.displayName}</h1>
        <p class="lead">
          {snapshot.examTitle ? `Objetivo: ${snapshot.examTitle} · ` : ''}
          {snapshot.examDateIso ? `Prova em ${formatDateBr(snapshot.examDateIso)} · ` : ''}
          {expiresAt ? `Link válido até ${formatDateBr(expiresAt)}` : ''}
        </p>
        <p class={age > 7 ? 'mentor-freshness mentor-freshness--stale' : 'mentor-freshness'}>
          <strong>Dados de {formatDateBr(snapshot.generatedAtIso)}</strong>
          {age > 7
            ? ` · há ${age} dias. O resumo se atualiza quando o aluno abre o app; estes números podem estar desatualizados.`
            : ' · o resumo se atualiza sempre que o aluno abre o app.'}
        </p>
      </div>

      <section aria-label="Resumo de horas, questões e constância">
        <div class="tool-kpis">
          <div class="tool-kpi">
            <span class="tool-kpi-label">Horas nos últimos 7 dias</span>
            <strong class="tool-kpi-value">{formatMentorDuration(snapshot.last7dMinutes)}</strong>
            <span class="note">{snapshot.activeDays7d}/7 dias ativos na semana</span>
          </div>
          <div class="tool-kpi">
            <span class="tool-kpi-label">Horas nos últimos 30 dias</span>
            <strong class="tool-kpi-value">{formatMentorDuration(snapshot.last30dMinutes)}</strong>
            <span class="note">Sequência atual: {pluralize(snapshot.streakDays, 'dia')}</span>
          </div>
          <div class="tool-kpi">
            <span class="tool-kpi-label">Questões (30 dias)</span>
            <strong class="tool-kpi-value">{snapshot.questions30d} questões</strong>
            <span class="note">
              {snapshot.accuracyPercent30d !== null
                ? `${snapshot.accuracyPercent30d}% de acerto geral`
                : 'Sem questões registradas nos últimos 30 dias'}
            </span>
          </div>
        </div>
      </section>

      <h2>Desempenho por disciplina (últimos 30 dias)</h2>
      {snapshot.subjects.length > 0 ? (
        <div class="table-wrap">
          <table class="mentor-subjects">
            <thead>
              <tr>
                <th scope="col">Disciplina</th>
                <th scope="col" class="num">
                  Tempo (30d)
                </th>
                <th scope="col" class="num">
                  Questões
                </th>
                <th scope="col" class="num">
                  Acerto
                </th>
                <th scope="col" class="num">
                  Tópicos concluídos
                </th>
              </tr>
            </thead>
            <tbody>
              {snapshot.subjects.map((subj, index) => (
                <tr key={`${index}-${subj.name}`}>
                  <th scope="row">{subj.name}</th>
                  <td class="num" data-label="Tempo (30d)">
                    {formatMentorDuration(subj.minutes30d)}
                  </td>
                  <td class="num" data-label="Questões">
                    {subj.questions30d}
                  </td>
                  <td class="num" data-label="Acerto">
                    {subj.accuracyPercent30d !== null ? `${subj.accuracyPercent30d}%` : '—'}
                  </td>
                  <td class="num" data-label="Tópicos concluídos">
                    {subj.topicsCompleted} / {subj.topicsTotal}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p class="note">O aluno ainda não possui disciplinas registradas neste resumo.</p>
      )}

      <MentorNoteForm
        token={token}
        baseUrl={baseUrl}
        studentName={snapshot.displayName}
        initialNote={payload.mentorNote}
        initialNoteAt={payload.mentorNoteAt}
      />

      <div class="guide-cta-box">
        <h2>Como o aluno registra estes números</h2>
        <p>
          No Extrato de Estudos: ciclos ponderados, caderno de erros com revisão espaçada SM-2 e
          relatórios semanais sem planilhas manuais. Gratuito para começar.
        </p>
        <div class="guide-actions">
          <a class="cta-accent" href="/">
            Conhecer o Extrato de Estudos
          </a>
          <a class="cta-on-dark" href="/editais">
            Explorar editais prontos
          </a>
        </div>
      </div>
    </main>
  );
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  const root = document.getElementById('mentor-root');
  if (root) render(<MentorSnapshotView />, root);
}
