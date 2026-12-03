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
        const parsed = JSON.parse(raw) as { sessions?: unknown };
        if (Array.isArray(parsed?.sessions)) {
          sessions = parsed.sessions as WeeklyShareSessionInput[];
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
