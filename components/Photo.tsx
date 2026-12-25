import Image from "./MediaImage";

type PhotoProps = {
  src?: string;
  alt: string;
  sizes: string;
  priority?: boolean;
};

/**
 * Fills its (position: relative, overflow: hidden) parent with a photograph.
 * Renders nothing when no `src` is set, which leaves the empty panel from the design.
 */
export default function Photo({ src, alt, sizes, priority }: PhotoProps) {
  if (!src) return null;
  return (
    <Image
      src={src}
      variant="preview"
      alt={alt}
      fill
      quality={90}
      sizes={sizes}
      priority={priority}
      // Bias the crop upward so faces stay in frame when a portrait shot fills a wider slot.
      style={{ objectFit: "cover", objectPosition: "50% 35%" }}
    />
  );
}
