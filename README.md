<p align="center">
    <img src="https://assets.dice-roller.dev/logos/logo.svg" alt="RPG Dice Roller" width="200"/>
</p>

# RPG Dice Roller Playground Share

A small, dependency-free TypeScript library for encoding and decoding [Dice Roller Playground](https://tools.dice-roller.dev/playground) share data. Works in modern browsers and Node.js 22 or newer with native Compression Streams.

## Installation

```sh
npm install @dice-roller/playground-share@next
```

## Share notation and variable data

```ts
import { encode, decode } from "@dice-roller/playground-share";

const encoded = await encode({
  notation: "d20+$character.attackBonus",
  data: { character: { attackBonus: 3, isPoisoned: false } },
});

const url = new URL("https://tools.dice-roller.dev/playground");
url.hash = "play=" + encoded;

const { notation, data } = await decode(encoded);
```

The encoded value starts with `v1.` and contains only URL-safe characters. It does not include the host, `#play=` prefix or a complete URL. The Playground must use the same v1 defaults (including empty notation) when decoding these links. Settings-only links populate the form; they do not roll automatically.

`decode` returns the current notation and variable data only (defaulting to an empty object when omitted). It does not restore history or evaluate notation.

## Full snapshots

```ts
import { encodeSnapshot, decodeSnapshot } from "@dice-roller/playground-share";

const encoded = await encodeSnapshot({
  s: { notation: "4d6kh3", presenter: "SVG" },
});

const { version, snapshot } = await decodeSnapshot(encoded);
```

These low-level helpers preserve the existing packed snapshot structure: settings (`s`), contexts (`c`), history (`r`), preview index (`p`) and latest result (`l`). Encoding and decoding use v1. The consumer is responsible for interpreting settings defaults, packing and restoring rolls, and validating application-specific settings and variable semantics. No dice roller or presenter dependency is required.

Both APIs use JSON, UTF-8, zlib-wrapped DEFLATE and unpadded Base64url, just like the existing Playground. They enforce a 1 MiB uncompressed limit and a 2,000-character fragment budget (including `#play=`). Callers must also check the final complete URL against `maxShareUrlLength` (2,000 characters), as the library does not know the host or path length. Invalid or oversized inputs reject the promise. Share data is not encrypted; do not include secrets.

## Development

```sh
npm ci
npm run typecheck
npm run test:coverage
npm run build
```

The shared Dice Roller release workflows prepare release PRs and stage npm packages for maintainer approval. The `next` branch uses prerelease versions and the npm `next` dist-tag. npm trusted publishing must be configured for this repository's `publish.yml` workflow before staging can succeed.
