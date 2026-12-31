const rows = require("../data/calibration.json");
const avg = (a, f) =>
  a.length ? a.reduce((s, r) => s + f(r), 0) / a.length : null;
const result = {};
for (const k of ["logit", "constant", "table"]) {
  function summary(a) {
    return {
      n: a.length,
      predicted: avg(a, (r) => r[k]),
      observed: avg(a, (r) => r.y),
      brier: avg(a, (r) => (r[k] - r.y) ** 2),
    };
  }
  result[k] = {
    ...summary(rows),
    bands: Array.from({ length: 5 }, (_, i) => ({
      lower: i / 5,
      ...summary(rows.filter((r) => Math.min(4, Math.floor(5 * r[k])) === i)),
    })),
  };
}
console.log(JSON.stringify(result, null, 2));
