export type JsonValue = null | boolean | number | string | JsonObject | JsonValue[];
export type JsonObject = { [key: string]: JsonValue };

/** Variable bindings; actual notation evaluation is the caller's responsibility. */
export type PlaygroundData = JsonObject;

export interface PlaygroundInput {
  notation: string;
  data?: PlaygroundData;
}

export type ShareVersion = "v1";

/** Wire-format snapshot. Application-specific roll and presenter validation stays in the Playground. */
export interface PackedSnapshot {
  s?: JsonObject;
  c?: JsonValue[];
  r?: JsonValue[];
  p?: number;
  l?: JsonValue[];
}

export interface DecodedSnapshot {
  version: ShareVersion;
  snapshot: PackedSnapshot;
}
