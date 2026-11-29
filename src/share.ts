import type {
  DecodedSnapshot,
  JsonObject,
  PackedSnapshot,
  PlaygroundInput,
} from "./types.js";

export const currentVersion = "v1" as const;
export const maxShareUrlLength = 2000;
export const maxSnapshotBytes = 1024 * 1024;

function isObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validateSnapshot(value: unknown): asserts value is PackedSnapshot {
  if (!isObject(value)) throw new Error("Invalid Playground snapshot.");
  if (
    (Object.hasOwn(value, "s") && !isObject(value.s)) ||
    (Object.hasOwn(value, "c") && !Array.isArray(value.c)) ||
    (Object.hasOwn(value, "r") && !Array.isArray(value.r)) ||
    (Object.hasOwn(value, "l") && !Array.isArray(value.l)) ||
    (Object.hasOwn(value, "p") &&
      (typeof value.p !== "number" ||
        !Number.isInteger(value.p) ||
        value.p < 0 ||
        value.p >= (Array.isArray(value.r) ? value.r.length : 0)))
  ) {
    throw new Error("Invalid Playground snapshot.");
  }
}

/** Return the versioned fragment value (without '#play=' or a host URL). */
export async function encodeSnapshot(snapshot: PackedSnapshot): Promise<string> {
  validateSnapshot(snapshot);
  const bytes = new TextEncoder().encode(JSON.stringify(snapshot));
  if (bytes.byteLength > maxSnapshotBytes) {
    throw new Error("The Playground snapshot is too large to share as a link.");
  }

  const stream = new Blob([bytes])
    .stream()
    .pipeThrough(new CompressionStream("deflate"));
  const compressed = new Uint8Array(await new Response(stream).arrayBuffer());
  if (compressed.length > maxShareUrlLength) {
    throw new Error("The Playground snapshot is too large to share as a link.");
  }

  const payload = btoa(String.fromCharCode(...compressed))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
  const encoded = currentVersion + "." + payload;
  if (encoded.length + "#play=".length > maxShareUrlLength) {
    throw new Error("The Playground snapshot is too large to share as a link.");
  }
  return encoded;
}

/** Decode an v1 fragment value without interpreting roll history. */
export async function decodeSnapshot(encoded: string): Promise<DecodedSnapshot> {
  if (encoded.length + "#play=".length > maxShareUrlLength) {
    throw new Error("The Playground share link is too large.");
  }
  const match = /^(v1)\.([\w-]+)$/.exec(encoded);
  const version = match?.[1];
  const payload = match?.[2];
  if (version !== currentVersion || !payload) {
    throw new Error("Invalid or unsupported Playground share link.");
  }

  const compressed = Uint8Array.from(
    atob(payload.replaceAll("-", "+").replaceAll("_", "/")),
    (character) => character.charCodeAt(0),
  );
  const reader = new Blob([compressed])
    .stream()
    .pipeThrough(new DecompressionStream("deflate"))
    .getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let json = "";
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxSnapshotBytes) {
        throw new Error("The shared snapshot is too large.");
      }
      json += decoder.decode(value, { stream: true });
    }
    json += decoder.decode();
  } finally {
    await reader.cancel();
  }

  const snapshot: unknown = JSON.parse(json);
  validateSnapshot(snapshot);
  return { version, snapshot };
}

/** Encode a settings-only example using the v1 wire format. */
export async function encode({ notation, data }: PlaygroundInput): Promise<string> {
  if (typeof notation !== "string" || (data !== undefined && !isObject(data))) {
    throw new Error("Invalid Playground notation or variable data.");
  }
  const s: JsonObject = {};
  if (notation !== "") s.notation = notation;
  if (data !== undefined && Object.keys(data).length) {
    s.variables = JSON.stringify(data);
  }
  return encodeSnapshot(Object.keys(s).length ? { s } : {});
}

/** Read notation and variable data from a share value, ignoring other settings. */
export async function decode(encoded: string): Promise<Required<PlaygroundInput>> {
  const { snapshot } = await decodeSnapshot(encoded);
  const settings = snapshot.s ?? {};
  const notation = Object.hasOwn(settings, "notation")
    ? settings.notation
    : "";
  const variables = Object.hasOwn(settings, "variables") ? settings.variables : "{}";
  if (typeof notation !== "string" || typeof variables !== "string") {
    throw new Error("Invalid Playground notation or variable data.");
  }
  const data: unknown = JSON.parse(variables);
  if (!isObject(data)) throw new Error("Invalid Playground variable data.");
  return { notation, data };
}
