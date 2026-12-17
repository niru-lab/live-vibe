/** Hands a captured photo/video from another screen (e.g. Discover camera button) to /create. One-shot, in memory. */
let pending: File | null = null;
export const setPendingPostMedia = (file: File) => { pending = file; };
export const takePendingPostMedia = (): File | null => { const f = pending; pending = null; return f; };
