import { crc32 } from "node:zlib";

/**
 * A zip file written as it is sent, for downloading many photographs at once. Photographs are already compressed, so each is
 * stored as it is (no compression): that keeps it fast, uses no memory beyond one chunk of the file being read, and lets the
 * size of the whole zip be known before it starts, so the browser can show how far the download has got.
 *
 * Plain zip, not zip64: at most 65,535 files and under 4 GiB in all (`zipFits` says whether a list fits).
 */

export type ZipEntry = {
  /** The name inside the zip. A "/" makes a folder: "Weddings/photo.jpg". */
  name: string;
  /** Opens the file's bytes, when its turn comes. */
  open: () => Promise<ReadableStream<Uint8Array> | null>;
  /** Its size in bytes. */
  size: number;
};

const FILE_HEADER = 30;
const DESCRIPTOR = 16;
const CENTRAL_HEADER = 46;
const END_RECORD = 22;
/** A little under 4 GiB, which is as far as the 32-bit sizes and offsets of a plain zip reach. */
const LIMIT = 0xffffffff - 1024 * 1024;

const nameBytes = (entry: ZipEntry) => Buffer.byteLength(entry.name, "utf8");

/** How many bytes the whole zip is, exactly. */
export function zipLength(entries: ZipEntry[]): number {
  let total = END_RECORD;
  for (const entry of entries) total += FILE_HEADER + nameBytes(entry) + entry.size + DESCRIPTOR + CENTRAL_HEADER + nameBytes(entry);
  return total;
}

/** Whether the list can be a plain zip. */
export const zipFits = (entries: ZipEntry[]) => entries.length <= 0xffff && zipLength(entries) <= LIMIT;

/** The time and date as a zip stores them (two seconds' resolution, years from 1980). */
function dosStamp(when: Date) {
  return {
    time: (when.getHours() << 11) | (when.getMinutes() << 5) | (when.getSeconds() >> 1),
    date: ((when.getFullYear() - 1980) << 9) | ((when.getMonth() + 1) << 5) | when.getDate(),
  };
}

// Bit 3: the sizes and the CRC come after the file (we only know the CRC once it has been read). Bit 11: names are UTF-8.
const FLAGS = 0x0808;

async function* pieces(entries: ZipEntry[]): AsyncGenerator<Uint8Array> {
  const { time, date } = dosStamp(new Date());
  const directory: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const name = Buffer.from(entry.name, "utf8");

    const header = Buffer.alloc(FILE_HEADER);
    header.writeUInt32LE(0x04034b50, 0);
    header.writeUInt16LE(20, 4);
    header.writeUInt16LE(FLAGS, 6);
    header.writeUInt16LE(0, 8); // stored
    header.writeUInt16LE(time, 10);
    header.writeUInt16LE(date, 12);
    // The CRC and the two sizes are zero here: the descriptor after the file has them.
    header.writeUInt16LE(name.length, 26);
    yield header;
    yield name;

    let crc = 0;
    let size = 0;
    const file = await entry.open();
    if (!file) throw new Error(`${entry.name} is not there any more.`);
    for await (const bytes of file as unknown as AsyncIterable<Uint8Array>) {
      crc = crc32(bytes, crc);
      size += bytes.length;
      yield bytes;
    }
    // The size was announced up front (Content-Length): a file that changed since would make the zip wrong, so fail the download.
    if (size !== entry.size) throw new Error(`${entry.name} changed while it was being sent.`);

    const descriptor = Buffer.alloc(DESCRIPTOR);
    descriptor.writeUInt32LE(0x08074b50, 0);
    descriptor.writeUInt32LE(crc, 4);
    descriptor.writeUInt32LE(size, 8);
    descriptor.writeUInt32LE(size, 12);
    yield descriptor;

    const record = Buffer.alloc(CENTRAL_HEADER);
    record.writeUInt32LE(0x02014b50, 0);
    record.writeUInt16LE(20, 4);
    record.writeUInt16LE(20, 6);
    record.writeUInt16LE(FLAGS, 8);
    record.writeUInt16LE(0, 10);
    record.writeUInt16LE(time, 12);
    record.writeUInt16LE(date, 14);
    record.writeUInt32LE(crc, 16);
    record.writeUInt32LE(size, 20);
    record.writeUInt32LE(size, 24);
    record.writeUInt16LE(name.length, 28);
    record.writeUInt32LE(offset, 42);
    directory.push(record, name);

    offset += FILE_HEADER + name.length + size + DESCRIPTOR;
  }

  const directorySize = directory.reduce((total, part) => total + part.length, 0);
  for (const part of directory) yield part;

  const end = Buffer.alloc(END_RECORD);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(directorySize, 12);
  end.writeUInt32LE(offset, 16);
  yield end;
}

/**
 * The zip of these files, as a stream to hand to a Response. Files are read one after the other, only as fast as the
 * browser takes the bytes, and nothing more is read once it stops (the download is canceled).
 */
export function zipStream(entries: ZipEntry[]): ReadableStream<Uint8Array> {
  const source = pieces(entries);
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      const next = await source.next();
      if (next.done) controller.close();
      else controller.enqueue(next.value);
    },
    async cancel() {
      await source.return(undefined);
    },
  });
}

/** Splits a long list into lists that each fit one zip, keeping the order. */
export function zipParts(entries: ZipEntry[]): ZipEntry[][] {
  const parts: ZipEntry[][] = [];
  let current: ZipEntry[] = [];
  let length = zipLength([]);
  for (const entry of entries) {
    const extra = zipLength([entry]) - zipLength([]);
    if (current.length > 0 && (length + extra > LIMIT || current.length >= 0xffff)) {
      parts.push(current);
      current = [];
      length = zipLength([]);
    }
    current.push(entry);
    length += extra;
  }
  if (current.length > 0) parts.push(current);
  return parts;
}
