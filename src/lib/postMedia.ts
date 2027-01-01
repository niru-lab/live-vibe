// Posts without a photo/video ("Nur Text posten") store an empty media_url.
// They must never be rendered through <img>/<video>: an empty image shows its alt text (the caption) inside
// a blank box – the "image with the text inside" bug reported on 01.01.2027.

export const isTextOnlyPost = (post: { media_url?: string | null } | null | undefined): boolean =>
  !(post?.media_url ?? '').trim();
