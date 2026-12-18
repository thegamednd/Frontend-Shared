import { describe, it, expect } from 'vitest';
import { MAX_AGE_ADJUST, ageAdjustError, ageAdjustText, ageAdjustValue, lifespanPctError, lifespanPctValue, mixAncestry } from './dynastyAncestry';

describe('age adjustment', () => {
    it('is null for blank and 0, and the number otherwise', () => {
        expect([undefined, null, '', ' ', 0, '0'].map(ageAdjustValue)).toEqual([null, null, null, null, null, null]);
        expect(['30', -40, ' 7 '].map(ageAdjustValue)).toEqual([30, -40, 7]);
    });
    it('needs a whole number in the range the server takes', () => {
        expect(['', 0, '30', -MAX_AGE_ADJUST, MAX_AGE_ADJUST].map(ageAdjustError)).toEqual(['', '', '', '', '']);
        expect(ageAdjustError('1.5')).toBe('Enter a whole number of years.');
        expect(ageAdjustError('old')).toBe('Enter a whole number of years.');
        expect(ageAdjustError(-MAX_AGE_ADJUST - 1)).toBe('Enter a number from -10000 to 10000.');
    });
    it('reads as a sentence', () => {
        expect(ageAdjustText(30)).toBe('Aged 30 years early');
        expect(ageAdjustText(-1)).toBe('Life extended by 1 year');
        expect(ageAdjustText(undefined)).toBe('');
    });
});

describe('lifespan percentage', () => {
    it('accepts blank, 100 and numbers up to 1000', () => {
        for (const v of ['', '  ', '100', '200', '62.5', 1000, null, undefined]) expect(lifespanPctError(v)).toBe('');
    });
    it('rejects text, zero, negatives and more than 1000', () => {
        expect(lifespanPctError('long')).toBe('Enter a number.');
        for (const v of ['0', '-5', '1000.5', '0.001']) expect(lifespanPctError(v)).toBe('Enter a number above 0, up to 1000.');
    });
    it('sends null for blank and 100, the default, and the number otherwise', () => {
        expect(['', '100', 100, 'long', null].map(lifespanPctValue)).toEqual([null, null, null, null, null]);
        expect(['200', '62.5', 50].map(lifespanPctValue)).toEqual([200, 62.5, 50]);
    });
});

describe('mixAncestry with a Dryad parent', () => {
    it('is a whole Dryad with a Dryad or an Elf, either way round', () => {
        expect(mixAncestry({ Dryad: 100 }, { Dryad: 100 })).toEqual({ Dryad: 100 });
        expect(mixAncestry({ Dryad: 100 }, { Elf: 100 })).toEqual({ Dryad: 100 });
        expect(mixAncestry({ Elf: 100 }, { Dryad: 100 })).toEqual({ Dryad: 100 });
        expect(mixAncestry({ Dryad: 100 }, { Elf: 50, Human: 50 })).toEqual({ Dryad: 100 });
    });

    it('has no mix to suggest with anyone else, since the fey race is random', () => {
        expect(mixAncestry({ Dryad: 100 }, { Human: 100 })).toBeNull();
        expect(mixAncestry({ Human: 100 }, { Dryad: 100 })).toBeNull();
        expect(mixAncestry({ Dryad: 100 }, { Elf: 25, Human: 75 })).toBeNull();
    });

    it('still averages when no parent is a Dryad', () => {
        expect(mixAncestry({ Human: 100 }, { Elf: 100 })).toEqual({ Elf: 50, Human: 50 });
    });
});

describe('mixAncestry with a Minotaur parent', () => {
    it('is a whole Minotaur whatever the other parent, even from a share of Minotaur blood', () => {
        expect(mixAncestry({ Minotaur: 100 }, { Human: 100 })).toEqual({ Minotaur: 100 });
        expect(mixAncestry({ Elf: 100 }, { Minotaur: 25, Human: 75 })).toEqual({ Minotaur: 100 });
        expect(mixAncestry({ Minotaur: 100 }, { Dryad: 100 })).toEqual({ Minotaur: 100 });
    });
});
