// Every way to change one value of a JSON value: another value of the same type, another
// type, null, left out, and one field too many. Yields [path, kind of change, whole copy].
"use strict";

function* places(value, at = []) {
  yield at;
  if (value && typeof value === "object") for (const key of Object.keys(value)) yield* places(value[key], [...at, key]);
}

const other = (value) => {
  if (typeof value === "string") return /^\d{4}-\d\d-\d\d$/.test(value) ? "2027-01-02" : `${value}x`;
  if (typeof value === "number") return value + 1;
  if (typeof value === "boolean") return !value;
  return Array.isArray(value) ? [...value, 1] : { ...value, extra: 1 };
};

function* mutations(original) {
  const text = JSON.stringify(original);
  for (const at of places(original)) {
    if (!at.length) continue;
    const key = at.at(-1);
    const inside = (copy) => at.slice(0, -1).reduce((one, step) => one[step], copy);
    for (const [change, apply] of [
      ["changed", (parent) => { parent[key] = other(parent[key]); }],
      ["type", (parent) => { parent[key] = typeof parent[key] === "string" ? 7 : "seven"; }],
      ["null", (parent) => { parent[key] = null; }],
      ["left out", (parent) => { if (Array.isArray(parent)) parent.splice(key, 1); else delete parent[key]; }],
    ]) {
      const copy = JSON.parse(text);
      apply(inside(copy));
      if (JSON.stringify(copy) !== text) yield [at, change, copy];
    }
  }
}

module.exports = { mutations };
