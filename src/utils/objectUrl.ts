interface ObjectUrlApi {
    createObjectURL(object: Blob | MediaSource): string;
    revokeObjectURL(url: string): void;
}

/**
 * Create a URL for a replacement source before releasing the previous URL.
 * This ordering keeps the current source usable if URL creation fails.
 */
export function replaceObjectUrl(
    object: Blob | MediaSource,
    previousUrl: string | null,
    api: ObjectUrlApi = URL
): string {
    const nextUrl = api.createObjectURL(object);
    if (previousUrl) api.revokeObjectURL(previousUrl);
    return nextUrl;
}
