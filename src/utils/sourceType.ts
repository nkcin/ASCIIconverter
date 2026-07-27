import type { SourceType } from '../types/effects';

const IMAGE_EXTENSIONS = new Set([
    'png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'avif', 'svg', 'ico', 'tif', 'tiff',
]);

const VIDEO_EXTENSIONS = new Set([
    'mp4', 'webm', 'ogv', 'ogg', 'mov', 'm4v', 'avi', 'mkv',
]);

const MODEL_EXTENSIONS = new Set(['glb', 'gltf']);

/**
 * Detect input source type from MIME type, falling back to file extension
 * when browsers leave `File.type` empty (common on some Windows drag-drop paths).
 *
 * Precedence when MIME and extension disagree:
 * 1. Model extensions (`.glb` / `.gltf`) always win — browsers often mislabel
 *    binary glTF as `application/octet-stream` or even `image/*`.
 * 2. Otherwise MIME wins when it is a recognized image/video/model type.
 * 3. Otherwise the file extension is used as a fallback.
 */
export function detectSourceType(file: File): Exclude<SourceType, null> | null {
    const extension = file.name.toLowerCase().split('.').pop() ?? '';
    const mime = (file.type || '').toLowerCase();

    // Model extension takes precedence over a conflicting MIME (see JSDoc).
    if (MODEL_EXTENSIONS.has(extension)) {
        return 'model';
    }

    if (mime === 'model/gltf-binary' || mime === 'model/gltf+json') {
        return 'model';
    }

    if (mime.startsWith('video/')) {
        return 'video';
    }

    if (mime.startsWith('image/')) {
        return 'image';
    }

    if (VIDEO_EXTENSIONS.has(extension)) {
        return 'video';
    }

    if (IMAGE_EXTENSIONS.has(extension)) {
        return 'image';
    }

    return null;
}
