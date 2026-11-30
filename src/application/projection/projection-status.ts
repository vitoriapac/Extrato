export const ACHIEVEMENT_PROJECTION_VERSION = 2;

export const PROJECTION_STATUS = Object.freeze({
  insufficient: 'insufficient_data',
  onTrack: 'on_track',
  attention: 'attention',
  atRisk: 'at_risk',
});

export { daysBetweenCalendarDates } from '../../core/date-utils.js';
