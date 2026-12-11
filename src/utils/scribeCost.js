// What the Scribe costs, in the same credits as the Lorekeeper. Must match API-Sessions src/utils/cost.ts, which
// enforces it and charges what each session really took once its report is ready.

/** Smallest balance that can start the Scribe. */
export const MIN_CREDITS_TO_START = 250;

const REPORT_BASE = 18;
const TRANSCRIPT_PER_MINUTE = 0.12;
const AUDIO_PER_MINUTE = 0.99;

// Without a measured length, each audio chunk is 30 seconds
const minutesOf = (session) =>
    Math.ceil((session?.audioDurationSeconds || (session?.chunkCount || 0) * 30) / 60);

/** Roughly what processing a session will cost. */
export function estimateCredits(session) {
    return Math.ceil(REPORT_BASE + (TRANSCRIPT_PER_MINUTE + AUDIO_PER_MINUTE) * minutesOf(session));
}

/** Roughly what writing its report again will cost. The audio is already transcribed. */
export function estimateRegenerateCredits(session) {
    return Math.ceil(REPORT_BASE + TRANSCRIPT_PER_MINUTE * minutesOf(session));
}

/** The balance needed to process a session. */
export function creditsNeeded(session) {
    return Math.max(MIN_CREDITS_TO_START, estimateCredits(session));
}
