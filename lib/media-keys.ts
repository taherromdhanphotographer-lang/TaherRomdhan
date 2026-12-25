/**
 * How stored files are named in the bucket, and so in their addresses (`/media/<key>`). No server code: the pages use it too.
 *
 *   public/<id>.<ext>               a collaboration's photograph or film: anyone may see it
 *   private/<client id>/<id>.<ext>  a client's own: that client and the studio only
 *
 * Beside an original are the smaller copies made in the browser at upload: `<key>.thumb.jpg`, `<key>.preview.jpg`, and a
 * film's cover, `<key>.poster.jpg`.
 */

const ID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

export const MEDIA_KEY = new RegExp(`^(?:public|private/(${ID}))/${ID}\\.(?:jpg|png|webp|avif|mp4|webm|mov)(?:\\.(?:thumb|preview|poster)\\.jpg)?$`);

/** "/media/<key>" of an original; group 1 is the file's id. */
export const UPLOAD_SRC = new RegExp(`^/media/(?:public/|private/${ID}/)(${ID})\\.(?:jpg|png|webp|avif|mp4|webm|mov)$`);

export type Variant = "thumb" | "preview" | "poster";

export const variantKey = (key: string, variant: Variant) => `${key}.${variant}.jpg`;

/** Where to send someone to save a file under a name of its own. A file of the site's library is saved from its own address. */
export const downloadHref = (src: string, name: string) => (src.startsWith("/media/") ? `${src}?download=${encodeURIComponent(name)}` : src);
