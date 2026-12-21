import type { en } from "./en";

/** The same shape with every string widened (so another language can hold other words in the same places). */
type Widen<T> = T extends string
  ? string
  : T extends readonly (infer Item)[]
    ? Widen<Item>[]
    : T extends object
      ? { [Key in keyof T]: Widen<T[Key]> }
      : T;

/** Everything the two translated pages say. English (./en.ts) defines it; every other language must match it. */
export type Dictionary = Widen<typeof en>;
