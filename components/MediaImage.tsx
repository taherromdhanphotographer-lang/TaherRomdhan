"use client";

import Image, { type ImageProps } from "next/image";
import { useState } from "react";

type Props = Omit<ImageProps, "src"> & {
  src: string;
  /** Which smaller copy of an uploaded photograph to show: the grid's or the viewer's. */
  variant?: "thumb" | "preview";
};

const ORIGINAL = /^\/media\/.+\/[0-9a-f-]{36}\.(?:jpg|png|webp|avif)$/;

/**
 * next/image for any photograph. One of the site's library is resized by Next as before. An uploaded one is in the private
 * bucket, which the resizer cannot read (it has no sign-in): it shows the smaller copy made at upload, or the original
 * when there is none.
 */
export default function MediaImage({ src, variant = "thumb", alt, ...props }: Props) {
  const [failed, setFailed] = useState("");
  const uploaded = src.startsWith("/media/");
  const copy = ORIGINAL.test(src) && failed !== src;
  return <Image {...props} alt={alt} src={copy ? `${src}?v=${variant}` : src} unoptimized={uploaded} onError={copy ? () => setFailed(src) : undefined} />;
}
