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

    it('falls back to the final extension for generic drag/drop MIME types', () => {
        expect(detectSourceType(makeFile('archive.final.PNG', 'application/octet-stream'))).toBe('image');
        expect(detectSourceType(makeFile('capture.backup.MOV', 'application/octet-stream'))).toBe('video');
        expect(detectSourceType(makeFile('scene.backup.GLB', 'application/octet-stream'))).toBe('model');
    });

    it('prefers model extension over a conflicting MIME', () => {
        // Browsers sometimes mislabel GLB binaries; extension wins by design.
        expect(detectSourceType(makeFile('hero.glb', 'image/png'))).toBe('model');
        expect(detectSourceType(makeFile('scene.gltf', 'application/octet-stream'))).toBe('model');
    });

    it('prefers MIME over a conflicting non-model extension', () => {
        expect(detectSourceType(makeFile('clip.png', 'video/mp4'))).toBe('video');
        expect(detectSourceType(makeFile('frame.mp4', 'image/jpeg'))).toBe('image');
    });

    it('rejects unknown types', () => {
        expect(detectSourceType(makeFile('notes.txt', 'text/plain'))).toBeNull();
        expect(detectSourceType(makeFile('archive.zip', ''))).toBeNull();
        expect(detectSourceType(makeFile('scene.gltf.exe', 'application/octet-stream'))).toBeNull();
        expect(detectSourceType(makeFile('', ''))).toBeNull();
    });
});
