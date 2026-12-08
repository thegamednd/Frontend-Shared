import { describe, it, expect } from 'vitest';
import { realmRemovalDate, formatRemovalDate, formatLastOpened } from './realmRemoval.js';

const policy = { Stage: 1, LastActive: '2026-06-02T10:00:00.000Z', DeleteAt: '2027-01-06T00:00:00.000Z' };

describe('realmRemovalDate', () => {
    it('is null without a countdown', () => {
        expect(realmRemovalDate({ Name: 'Mirren' })).toBeNull();
        expect(realmRemovalDate(null)).toBeNull();
    });

    it('returns the removal date while the countdown is pending', () => {
        const date = realmRemovalDate({ InactivityPolicy: policy, LastAccessedAt: '2026-06-02T10:00:00.000Z' });
        expect(date.toISOString()).toBe('2027-01-06T00:00:00.000Z');
        expect(formatRemovalDate(date)).toBe('January 6, 2027');
    });

    it('still warns when the user has never opened the realm', () => {
        expect(realmRemovalDate({ InactivityPolicy: policy })).not.toBeNull();
    });

    it('is null once the user has opened the realm since the countdown started', () => {
        expect(realmRemovalDate({ InactivityPolicy: policy, LastAccessedAt: '2026-12-07T09:00:00.000Z' })).toBeNull();
    });

    it('is null when the stored date cannot be read', () => {
        expect(realmRemovalDate({ InactivityPolicy: { ...policy, DeleteAt: 'soon' } })).toBeNull();
    });
});

describe('formatLastOpened', () => {
    it('leaves the year out for the current year only', () => {
        const now = new Date('2026-12-07T12:00:00Z');
        expect(formatLastOpened('2026-06-02T12:00:00.000Z', now)).toBe('June 2');
        expect(formatLastOpened('2025-06-02T12:00:00.000Z', now)).toBe('June 2, 2025');
        expect(formatLastOpened(undefined, now)).toBe('');
    });
});
