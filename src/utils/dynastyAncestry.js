// Ancestry is a map of race name to percentage, always totalling 100.
// The same rules live in API-Dynasties src/services/ancestry.ts; keep the two
// in step so the dialog shows exactly what the server will save.

// A race share below this is dropped and spread over the person's other races.
export const MIN_SHARE = 10;

const round2 = (n) => Math.round(n * 100) / 100;

export function normalizeAncestry(input) {
    let entries = Object.entries(input || {}).filter(([, v]) => Number.isFinite(v) && v > 0);
    if (!entries.length) return {};
    for (;;) {
        const total = entries.reduce((s, [, v]) => s + v, 0);
        entries = entries.map(([k, v]) => [k, (v * 100) / total]);
        const kept = entries.filter(([, v]) => v >= MIN_SHARE);
        if (kept.length === entries.length) break;
        entries = kept.length ? kept : [entries.reduce((a, b) => (b[1] > a[1] ? b : a))];
    }
    const rounded = entries.map(([k, v]) => [k, round2(v)]);
    const diff = round2(100 - rounded.reduce((s, [, v]) => s + v, 0));
    if (diff !== 0) {
        const largest = rounded.reduce((a, b) => (b[1] > a[1] ? b : a));
        largest[1] = round2(largest[1] + diff);
    }
    return Object.fromEntries(rounded.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])));
}

// A child's mix: the average of both parents, then the 10% rule.
export function mixAncestry(a, b) {
    if (!a || !b || !Object.keys(a).length || !Object.keys(b).length) return null;
    // A Minotaur parent, by any share, has a whole Minotaur (a boy); it outranks
    // the Dryad rule, as in API-Dynasties ancestry.ts.
    if ((a.Minotaur ?? 0) > 0 || (b.Minotaur ?? 0) > 0) return { Minotaur: 100 };
    // Dryads are never mixed (API-Dynasties ancestry.ts): with a Dryad or an
    // Elf (half or more Elf) the child is a whole Dryad; with anyone else it is
    // one of the fey races at random, so there is no mix to suggest (null).
    const dryadA = (a.Dryad ?? 0) > 0;
    const dryadB = (b.Dryad ?? 0) > 0;
    if (dryadA || dryadB) {
        const other = dryadA ? b : a;
        return (dryadA && dryadB) || (other.Elf ?? 0) >= 50 ? { Dryad: 100 } : null;
    }
    const mixed = {};
    for (const [k, v] of Object.entries(a)) mixed[k] = (mixed[k] ?? 0) + v / 2;
    for (const [k, v] of Object.entries(b)) mixed[k] = (mixed[k] ?? 0) + v / 2;
    return normalizeAncestry(mixed);
}

// Years of unnatural ageing (positive) or extended life (negative). The same limit as API-Dynasties validation.ts.
export const MAX_AGE_ADJUST = 10000;

const isBlank = (v) => v === null || v === undefined || String(v).trim() === '';

// What is wrong with a typed age adjustment, or '' when it can be saved. Blank and 0 both mean none.
export function ageAdjustError(input) {
    if (isBlank(input)) return '';
    const n = Number(input);
    if (!Number.isInteger(n)) return 'Enter a whole number of years.';
    if (Math.abs(n) > MAX_AGE_ADJUST) return `Enter a number from -${MAX_AGE_ADJUST} to ${MAX_AGE_ADJUST}.`;
    return '';
}

export function ageAdjustValue(input) {
    return isBlank(input) ? null : Number(input) || null;
}

// A person's own lifespan percentage: it multiplies their race's lifespan (100 is normal, 200 lives twice as long).
// The same limit as API-Dynasties validation.ts. Blank means 100.
export const MAX_LIFESPAN_PCT = 1000;

export function lifespanPctError(input) {
    if (isBlank(input)) return '';
    const n = Number(input);
    if (!Number.isFinite(n)) return 'Enter a number.';
    const rounded = Math.round(n * 100) / 100;
    if (rounded <= 0 || rounded > MAX_LIFESPAN_PCT) return `Enter a number above 0, up to ${MAX_LIFESPAN_PCT}.`;
    return '';
}

// What the form sends: null for blank or 100 (the default), else the number.
export function lifespanPctValue(input) {
    if (isBlank(input) || lifespanPctError(input)) return null;
    const n = Number(input);
    return n === 100 ? null : n;
}

// "Aged 30 years early" or "Life extended by 40 years"; '' when there is none.
export function ageAdjustText(years) {
    if (!years) return '';
    const n = Math.abs(years);
    const span = `${n} ${n === 1 ? 'year' : 'years'}`;
    return years > 0 ? `Aged ${span} early` : `Life extended by ${span}`;
}

// "Elf 75%, Dwarf 25%", largest share first.
export function ancestryText(ancestry) {
    return Object.entries(ancestry || {})
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .map(([race, share]) => `${race} ${share}%`)
        .join(', ');
}
