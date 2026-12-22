import { readCurrentPersistentState } from '../../bootstrap/wire-cloud-saas-sync.js';
import { createClock } from '../../core/clock.js';
import {
  buildWeeklyShareCardData,
  type WeeklyShareCardData,
  type WeeklyShareSessionInput,
} from '../../domain/analytics/weekly-share-card.js';
import { STORAGE_KEY } from '../../state/schema.js';
import { repositoryReadLocalState } from '../../storage/repository.js';

export interface GetWeeklyShareCardOptions {
  displayName?: string | null;
  sessionsOverride?: ReadonlyArray<WeeklyShareSessionInput>;
  todayLocalDate?: string;
}

export function getWeeklyShareCardData(
  options: GetWeeklyShareCardOptions = {}
): WeeklyShareCardData {
  let sessions: ReadonlyArray<WeeklyShareSessionInput> = options.sessionsOverride ?? [];

  if (!options.sessionsOverride) {
    const liveState = typeof document !== 'undefined' ? readCurrentPersistentState(document) : null;
    if (liveState && Array.isArray(liveState.studySessions)) {
      sessions = liveState.studySessions as WeeklyShareSessionInput[];
    } else {
      const raw = repositoryReadLocalState(STORAGE_KEY);
      if (raw) {
        try {
          const parsed = JSON.parse(raw) as { studySessions?: unknown };
          if (Array.isArray(parsed?.studySessions)) {
            sessions = parsed.studySessions as WeeklyShareSessionInput[];
          }
        } catch {
          sessions = [];
        }
      }
    }
  }

  const todayLocalDate = options.todayLocalDate ?? createClock().today();

  return buildWeeklyShareCardData({
    sessions,
    todayLocalDate,
    displayName: options.displayName,
  });
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Datas para os avisos de retenção (3.2): último dia estudado e data da prova, se houver. */
export function getRetentionDates(rawState?: string | null): {
  lastStudyOn?: string;
  examDate?: string;
} {
  let parsed: {
    studySessions?: Array<{ date?: unknown }>;
    examDate?: unknown;
  } | null = null;
  if (rawState === undefined) {
    const liveState = typeof document !== 'undefined' ? readCurrentPersistentState(document) : null;
    if (liveState) {
      parsed = liveState as {
        studySessions?: Array<{ date?: unknown }>;
        examDate?: unknown;
      };
    } else {
      const raw = repositoryReadLocalState(STORAGE_KEY);
      if (raw) {
        try {
          parsed = JSON.parse(raw) as typeof parsed;
        } catch {
          return {};
        }
      }
    }
  } else if (rawState) {
    try {
      parsed = JSON.parse(rawState) as typeof parsed;
    } catch {
      return {};
    }
  }
  if (!parsed) return {};
  const dates = (Array.isArray(parsed?.studySessions) ? parsed.studySessions : [])
    .map(session => String(session?.date ?? '').slice(0, 10))
    .filter(date => ISO_DATE.test(date))
    .sort();
  const examDate = String(parsed?.examDate ?? '').slice(0, 10);
  return {
    ...(dates.length ? { lastStudyOn: dates[dates.length - 1] } : {}),
    ...(ISO_DATE.test(examDate) ? { examDate } : {}),
  };
}
