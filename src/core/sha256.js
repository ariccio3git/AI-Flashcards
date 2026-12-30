// SHA-256 (FIPS 180-4) of a text in UTF-8, as 64 hexadecimal digits. Written out because
// the browser's own is asynchronous and missing on pages without https. It finds changes;
// it proves nothing about who made a file. Pure: nothing is read or written here.
(function (root) {
  "use strict";

  // The first 32 bits of the fractional part of a root of the first 64 primes.
  const primes = [];
  for (let n = 2; primes.length < 64; n++) if (primes.every((p) => n % p)) primes.push(n);
  const fraction = (value) => Math.floor((value - Math.floor(value)) * 2 ** 32);
  const START = primes.slice(0, 8).map((p) => fraction(Math.sqrt(p)));
  const K = Int32Array.from(primes, (p) => fraction(Math.cbrt(p)));

  function sha256(text) {
    const bytes = new TextEncoder().encode(text);
    // The end: what is left of the text, one bit, zeros, and the length in bits.
    const whole = bytes.length - (bytes.length % 64);
    const rest = bytes.length - whole;
    const end = new Uint8Array(rest < 56 ? 64 : 128);
    end.set(bytes.subarray(whole));
    end[rest] = 128;
    const length = new DataView(end.buffer);
    length.setUint32(end.length - 8, Math.floor(bytes.length / 2 ** 29));
    length.setUint32(end.length - 4, (bytes.length * 8) % 2 ** 32);

    const state = Int32Array.from(START);
    const w = new Int32Array(64);
    const blocks = (data, until) => {
      for (let at = 0; at < until; at += 64) {
        for (let i = 0; i < 16; i++) {
          const j = at + i * 4;
          w[i] = (data[j] << 24) | (data[j + 1] << 16) | (data[j + 2] << 8) | data[j + 3];
        }
        for (let i = 16; i < 64; i++) {
          const x = w[i - 15];
          const y = w[i - 2];
          const s0 = ((x >>> 7) | (x << 25)) ^ ((x >>> 18) | (x << 14)) ^ (x >>> 3);
          const s1 = ((y >>> 17) | (y << 15)) ^ ((y >>> 19) | (y << 13)) ^ (y >>> 10);
          w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
        }
        let [a, b, c, d, e, f, g, h] = state;
        for (let i = 0; i < 64; i++) {
          const s1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
          const t1 = (h + s1 + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
          const s0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
          const t2 = (s0 + ((a & b) ^ (a & c) ^ (b & c))) | 0;
          h = g; g = f; f = e; e = (d + t1) | 0;
          d = c; c = b; b = a; a = (t1 + t2) | 0;
        }
        [a, b, c, d, e, f, g, h].forEach((value, i) => { state[i] += value; });
      }
    };
    blocks(bytes, whole);
    blocks(end, end.length);
    return [...state].map((value) => (value >>> 0).toString(16).padStart(8, "0")).join("");
  }

  const api = { sha256 };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else (root.Flashcards = root.Flashcards || {}).sha256 = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
