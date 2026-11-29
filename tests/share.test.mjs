import assert from "node:assert/strict";
import { test } from "node:test";
import { deflateSync, inflateSync } from "node:zlib";
import { randomBytes } from "node:crypto";
import {
  encode,
  decode,
  encodeSnapshot,
  decodeSnapshot,
  maxShareUrlLength,
  maxSnapshotBytes,
} from "../dist/index.js";

function existingLink(snapshot, version = "v1") {
  return version + "." + deflateSync(JSON.stringify(snapshot)).toString("base64url");
}

test("settings-only links match the existing wire format", async () => {
  const input = {
    notation: "d20+$character.attackBonus [🎲 + # % & Welsh: ŵ]",
    data: { character: { attackBonus: 3, isPoisoned: false } },
  };
  const encoded = await encode(input);
  assert.match(encoded, /^v1\.[\w-]+$/);
  const raw = JSON.parse(inflateSync(Buffer.from(encoded.slice(3), "base64url")).toString());
  assert.deepEqual(raw, {
    s: { notation: input.notation, variables: JSON.stringify(input.data) },
  });
  assert.deepEqual(await decode(encoded), input);
});

test("defaults for v1 links", async () => {
  assert.deepEqual(await decode(await encode({ notation: "" })), {
    notation: "", data: {},
  });
  assert.deepEqual(await decode(existingLink({}, "v1")), {
    notation: "", data: {},
  });
  assert.deepEqual(await decodeSnapshot(existingLink({}, "v1")), {
    version: "v1", snapshot: {},
  });
  assert.deepEqual(await decode(await encode({ notation: "d6", data: {} })), {
    notation: "d6", data: {},
  });
});

test("preserves complete packed snapshots without evaluating rolls", async () => {
  const snapshot = {
    s: { notation: "d6", presenter: "SVG", variables: '{"bonus":3}' },
    c: [[{}, { bonus: 3 }]],
    r: [[0, { notation: "d6", rolls: [[4]] }]],
    p: 0,
    l: [0, { notation: "d6", rolls: [[2]] }],
  };
  for (const value of [await encodeSnapshot(snapshot), existingLink(snapshot)]) {
    assert.deepEqual(await decodeSnapshot(value), { version: "v1", snapshot });
    assert.deepEqual(await decode(value), { notation: "d6", data: { bonus: 3 } });
  }
});

test("rejects unsupported versions, corrupt streams, malformed JSON and invalid shapes", async () => {
  for (const value of [existingLink({}, "v2"), "v3.e30", "", "v1.!", "v1.a", "v1.AAAA"]) {
    await assert.rejects(decodeSnapshot(value));
  }
  const invalidJson = "v1." + deflateSync("{").toString("base64url");
  await assert.rejects(decodeSnapshot(invalidJson));
  for (const snapshot of [null, [], { s: [] }, { c: {} }, { r: {} }, { l: {} }, { p: -1 }, { p: 0 }]) {
    await assert.rejects(decodeSnapshot(existingLink(snapshot)), /Invalid Playground snapshot/);
    await assert.rejects(encodeSnapshot(snapshot), /Invalid Playground snapshot/);
  }
  for (const s of [{ notation: 5 }, { variables: [] }, { variables: "[]" }, { variables: "{" }]) {
    await assert.rejects(decode(existingLink({ s })));
  }
  await assert.rejects(encode({ notation: 1 }));
  await assert.rejects(encode({ notation: "d6", data: [] }));
});

test("enforces the compressed and uncompressed size limits", async () => {
  await assert.rejects(decodeSnapshot("v1." + "a".repeat(maxShareUrlLength)), /too large/);
  const oversized = { s: { notation: "x".repeat(maxSnapshotBytes) } };
  await assert.rejects(encodeSnapshot(oversized), /too large/);
  await assert.rejects(decodeSnapshot(existingLink(oversized)), /too large/);
  await assert.rejects(encode({ notation: randomBytes(4000).toString("hex") }), /too large/);
});

test("invalid UTF-8 is rejected", async () => {
  const invalid = "v1." + deflateSync(Buffer.from([0xff])).toString("base64url");
  await assert.rejects(decodeSnapshot(invalid));
});
