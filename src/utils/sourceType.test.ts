import { describe, expect, it } from 'vitest';
import { detectSourceType } from './sourceType';

function makeFile(name: string, type: string): File {
    return new File([new Uint8Array([0])], name, { type });
}

describe('detectSourceType', () => {
    it('uses MIME type when present', () => {
        expect(detectSourceType(makeFile('shot.bin', 'image/png'))).toBe('image');
        expect(detectSourceType(makeFile('clip.bin', 'video/mp4'))).toBe('video');
        expect(detectSourceType(makeFile('mesh.bin', 'model/gltf-binary'))).toBe('model');
    });

    it('falls back to extension when MIME is empty', () => {
        expect(detectSourceType(makeFile('photo.PNG', ''))).toBe('image');
        expect(detectSourceType(makeFile('movie.webm', ''))).toBe('video');
        expect(detectSourceType(makeFile('hero.glb', ''))).toBe('model');
        expect(detectSourceType(makeFile('scene.gltf', ''))).toBe('model');
    });

    it('rejects unknown types', () => {
        expect(detectSourceType(makeFile('notes.txt', 'text/plain'))).toBeNull();
        expect(detectSourceType(makeFile('archive.zip', ''))).toBeNull();
    });
});
