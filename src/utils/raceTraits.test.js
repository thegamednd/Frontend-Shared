import { describe, it, expect } from 'vitest';
import { normalizeTraits, traitsToShow } from './raceTraits';

describe('raceTraits', () => {
    it('reads stored traits, plain strings and capitalised keys alike', () => {
        expect(normalizeTraits([
            { name: 'Fey Ancestry', description: 'Hard to charm.' },
            'Darkvision',
            { Name: 'Trance', Description: 'Rests without sleep.' },
        ])).toEqual([
            { name: 'Fey Ancestry', description: 'Hard to charm.' },
            { name: 'Darkvision', description: '' },
            { name: 'Trance', description: 'Rests without sleep.' },
        ]);
    });

    it('gives nothing for missing or malformed traits', () => {
        expect(normalizeTraits(undefined)).toEqual([]);
        expect(normalizeTraits('Darkvision')).toEqual([]);
    });

    it('shows only traits with something in them, trimmed', () => {
        expect(traitsToShow([{ name: ' Horns ', description: '' }, { name: '', description: '' }, null]))
            .toEqual([{ name: 'Horns', description: '' }]);
    });
});
