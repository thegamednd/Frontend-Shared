// How long a Scribe recording runs before it asks whether to carry on, in minutes.

export const MIN_CHECK_MINUTES = 30;
export const MAX_CHECK_MINUTES = 240;
const DEFAULT_CHECK_MINUTES = 120;
const SAVED_AS = 'preferredScribeDurationMinutes';

/** The length this person chose last time. */
export function loadCheckMinutes() {
    const saved = parseInt(localStorage.getItem(SAVED_AS) || '', 10);
    return saved >= MIN_CHECK_MINUTES && saved <= MAX_CHECK_MINUTES ? saved : DEFAULT_CHECK_MINUTES;
}

export function saveCheckMinutes(minutes) {
    localStorage.setItem(SAVED_AS, String(minutes));
}

/** 45 is "45m", 120 is "2h", 135 is "2h 15m". */
export function formatHm(totalMinutes) {
    const h = Math.floor(totalMinutes / 60);
    const m = totalMinutes % 60;
    if (h === 0) return `${m}m`;
    return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

/** 75 seconds is "01:15", an hour more is "01:01:15". */
export function formatDuration(seconds) {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    const parts = h > 0 ? [h, m, s] : [m, s];
    return parts.map((n) => String(n).padStart(2, '0')).join(':');
}
