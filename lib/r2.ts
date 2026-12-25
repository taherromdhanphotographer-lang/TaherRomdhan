import "server-only";
import { createHash } from "node:crypto";
import { AwsClient, AwsV4Signer } from "aws4fetch";

/**
 * The private R2 bucket, spoken to through its S3 API. The same code runs on a developer's computer and on Cloudflare Workers:
 * R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY and R2_BUCKET say which bucket (see .env.example).
 * The browser never gets these keys: it gets signed addresses, each good for one thing and for a few hours.
 */

function config() {
  // A value pasted into a dashboard can carry spaces, a new line or quotes, and the address made from it would not be one.
  const read = (name: string) => process.env[name]?.trim().replace(/^["']+|["']+$/g, "").trim();
  const [account, accessKeyId, secretAccessKey, bucket] = ["R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET"].map(read);
  if (!account || !accessKeyId || !secretAccessKey || !bucket) return null;
  return { accessKeyId, secretAccessKey, base: `https://${account}.r2.cloudflarestorage.com/${bucket}` };
}

export const storageReady = () => config() !== null;

function need() {
  const found = config();
  if (!found) throw new Error("R2 is not set up: R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY and R2_BUCKET are needed.");
  return found;
}

const urlOf = (key: string, query: Record<string, string> = {}) => {
  const url = new URL(`${need().base}/${key.split("/").map(encodeURIComponent).join("/")}`);
  for (const [name, value] of Object.entries(query)) url.searchParams.set(name, value);
  return url;
};

async function send(url: URL, init: RequestInit = {}): Promise<Response> {
  const { accessKeyId, secretAccessKey } = need();
  const client = new AwsClient({ accessKeyId, secretAccessKey, service: "s3", region: "auto", retries: 3 });
  const response = await client.fetch(url.toString(), init);
  if (!response.ok && response.status !== 404) throw new Error(`R2 refused a request (${response.status}): ${(await response.text()).slice(0, 300)}`);
  return response;
}

const xmlValue = (xml: string, tag: string) => xml.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`))?.[1];
const escapeXml = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** How long a signed address works. */
const SIGNED_SECONDS = 12 * 60 * 60;

/**
 * An address the browser can use by itself to GET a file or PUT one. Its time is rounded down to the hour, so a picture keeps
 * the same address for an hour and the browser can keep its copy.
 */
export async function signedUrl(method: "GET" | "PUT", key: string, query: Record<string, string> = {}): Promise<string> {
  const { accessKeyId, secretAccessKey } = need();
  const url = urlOf(key, { ...query, "X-Amz-Expires": String(SIGNED_SECONDS) });
  const hour = new Date();
  hour.setUTCMinutes(0, 0, 0);
  const datetime = hour.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const signer = new AwsV4Signer({ method, url: url.toString(), accessKeyId, secretAccessKey, service: "s3", region: "auto", datetime, signQuery: true });
  return (await signer.sign()).url.toString();
}

export async function startMultipart(key: string, contentType: string): Promise<string> {
  const response = await send(urlOf(key, { uploads: "" }), { method: "POST", headers: { "Content-Type": contentType } });
  const id = xmlValue(await response.text(), "UploadId");
  if (!id) throw new Error("R2 did not start the upload.");
  return id;
}

export type Part = { number: number; etag: string; size: number };

/** The pieces that have arrived, or null when there is no such upload (finished, or given up on). */
export async function listParts(key: string, uploadId: string): Promise<Part[] | null> {
  const parts: Part[] = [];
  let marker = "0";
  for (;;) {
    const response = await send(urlOf(key, { uploadId, "part-number-marker": marker }));
    if (response.status === 404) return null;
    const xml = await response.text();
    for (const [, block] of xml.matchAll(/<Part>([\s\S]*?)<\/Part>/g)) {
      parts.push({ number: Number(xmlValue(block, "PartNumber")), etag: (xmlValue(block, "ETag") ?? "").replace(/&quot;|"/g, ""), size: Number(xmlValue(block, "Size")) });
    }
    const next = xmlValue(xml, "NextPartNumberMarker");
    if (xmlValue(xml, "IsTruncated") !== "true" || !next) return parts;
    marker = next;
  }
}

export async function completeMultipart(key: string, uploadId: string, parts: Part[]): Promise<void> {
  const body = `<CompleteMultipartUpload>${[...parts]
    .sort((a, b) => a.number - b.number)
    .map((part) => `<Part><PartNumber>${part.number}</PartNumber><ETag>"${part.etag}"</ETag></Part>`)
    .join("")}</CompleteMultipartUpload>`;
  const response = await send(urlOf(key, { uploadId }), { method: "POST", body });
  const answer = await response.text();
  // This call can answer 200 and still have failed.
  if (!response.ok || answer.includes("<Error>")) throw new Error(`R2 could not put the file together: ${answer.slice(0, 300)}`);
}

export async function abortMultipart(key: string, uploadId: string): Promise<void> {
  await send(urlOf(key, { uploadId }), { method: "DELETE" });
}

/** The size of a stored file, or null when there is none. */
export async function sizeOf(key: string): Promise<number | null> {
  const response = await send(urlOf(key), { method: "HEAD" });
  return response.ok ? Number(response.headers.get("content-length")) : null;
}

/** A stored file as a stream (it is never held in memory), or null when there is none. */
export async function readObject(key: string): Promise<ReadableStream<Uint8Array> | null> {
  const response = await send(urlOf(key));
  return response.ok ? response.body : null;
}

/** Deletes up to 1,000 files in one request. A file that is not there is no trouble. */
export async function deleteObjects(keys: string[]): Promise<void> {
  if (keys.length === 0) return;
  const body = `<Delete><Quiet>true</Quiet>${keys.map((key) => `<Object><Key>${escapeXml(key)}</Key></Object>`).join("")}</Delete>`;
  const url = new URL(need().base);
  url.searchParams.set("delete", "");
  const response = await send(url, { method: "POST", body, headers: { "Content-MD5": createHash("md5").update(body).digest("base64") } });
  const answer = await response.text();
  if (!response.ok || answer.includes("<Error>")) throw new Error(`R2 could not delete some files: ${answer.slice(0, 300)}`);
}
