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
  const raw = rawState === undefined ? repositoryReadLocalState(STORAGE_KEY) : rawState;
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as {
      studySessions?: Array<{ date?: unknown }>;
      examDate?: unknown;
    };
    const dates = (Array.isArray(parsed?.studySessions) ? parsed.studySessions : [])
      .map(session => String(session?.date ?? '').slice(0, 10))
      .filter(date => ISO_DATE.test(date))
      .sort();
    const examDate = String(parsed?.examDate ?? '').slice(0, 10);
    return {
      ...(dates.length ? { lastStudyOn: dates[dates.length - 1] } : {}),
      ...(ISO_DATE.test(examDate) ? { examDate } : {}),
    };
  } catch {
    return {};
  }
}
