// Calendar dates as "YYYY-MM-DD" strings, which compare correctly as text.
// Rules: docs/learning-model.md "Dates and time zones" [A].
// Plain script: loaded by a <script> tag in the page and by require() in Node.
(function (root) {
  "use strict";

  const pad = (n, width) => String(n).padStart(width, "0");
  const format = (y, m, d) => `${pad(y, 4)}-${pad(m, 2)}-${pad(d, 2)}`;
  const fromUTC = (date) => format(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());

  // Calendar arithmetic in UTC, where every day is 24 hours, so daylight saving cannot shift it.
  function shift(date, days) {
    const [y, m, d] = date.split("-").map(Number);
    return fromUTC(new Date(Date.UTC(y, m - 1, d + days)));
  }

  function isDate(value) {
    return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && shift(value, 0) === value;
  }

  function addDays(date, days) {
    if (!isDate(date)) throw new TypeError(`Not a calendar date: ${date}`);
    if (!Number.isInteger(days)) throw new TypeError(`Not a whole number of days: ${days}`);
    return shift(date, days);
  }

  // The device's local calendar date at the given moment. The caller supplies the clock (D-04).
  function toLocalDate(moment) {
    if (!(moment instanceof Date) || Number.isNaN(moment.getTime())) throw new TypeError("Not a valid Date.");
    return format(moment.getFullYear(), moment.getMonth() + 1, moment.getDate());
  }

  const api = { isDate, addDays, toLocalDate };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else (root.Flashcards = root.Flashcards || {}).dates = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
