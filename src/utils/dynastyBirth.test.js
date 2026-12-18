import { describe, it, expect } from 'vitest';
import { isOutsideMarriage } from './dynastyBirth.js';

describe('isOutsideMarriage', () => {
    it.each([
        [{ legitimate: false }, true],
        [{ legitimate: undefined, otherParentId: 'p1' }, true],
        [{ legitimate: undefined, otherParentId: null }, false],
        [{ legitimate: true, otherParentId: 'p1' }, false],
        [{ legitimate: false, adopted: true }, false],
    ])('%o is %s', (child, outside) => {
        expect(isOutsideMarriage(child)).toBe(outside);
    });
});
