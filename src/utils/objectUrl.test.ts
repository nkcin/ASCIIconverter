import { describe, expect, it, vi } from 'vitest';
import { replaceObjectUrl } from './objectUrl';

describe('replaceObjectUrl', () => {
    it('creates the replacement before revoking the previous source', () => {
        const calls: string[] = [];
        const api = {
            createObjectURL: vi.fn(() => {
                calls.push('create');
                return 'blob:new';
            }),
            revokeObjectURL: vi.fn(() => {
                calls.push('revoke');
            }),
        };

        expect(replaceObjectUrl(new Blob(['new']), 'blob:old', api)).toBe('blob:new');
        expect(calls).toEqual(['create', 'revoke']);
        expect(api.revokeObjectURL).toHaveBeenCalledWith('blob:old');
    });

    it('preserves the previous source when replacement URL creation fails', () => {
        const api = {
            createObjectURL: vi.fn(() => {
                throw new Error('unsupported');
            }),
            revokeObjectURL: vi.fn(),
        };

        expect(() => replaceObjectUrl(new Blob(['bad']), 'blob:old', api)).toThrow('unsupported');
        expect(api.revokeObjectURL).not.toHaveBeenCalled();
    });

    it('does not revoke anything when there is no previous source', () => {
        const api = {
            createObjectURL: vi.fn(() => 'blob:first'),
            revokeObjectURL: vi.fn(),
        };

        expect(replaceObjectUrl(new Blob(['first']), null, api)).toBe('blob:first');
        expect(api.revokeObjectURL).not.toHaveBeenCalled();
    });
});
