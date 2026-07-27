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
 */
export function detectSourceType(file: File): Exclude<SourceType, null> | null {
    const extension = file.name.toLowerCase().split('.').pop() ?? '';
    const mime = (file.type || '').toLowerCase();

    if (MODEL_EXTENSIONS.has(extension) || mime === 'model/gltf-binary' || mime === 'model/gltf+json') {
        return 'model';
    }

    if (mime.startsWith('video/') || VIDEO_EXTENSIONS.has(extension)) {
        return 'video';
    }

    if (mime.startsWith('image/') || IMAGE_EXTENSIONS.has(extension)) {
        return 'image';
    }

    return null;
}
