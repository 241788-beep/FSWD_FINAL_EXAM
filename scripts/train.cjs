const rows = require("../data/nights.json"),
  fs = require("fs");
const train = rows.filter((r) => r.night <= 75),
  dev = rows.filter((r) => r.night > 75 && r.night <= 90),
  test = rows.filter((r) => r.night > 90);
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
const w = [0, 0, 0, 0],
  x = (s) => [1, s.cloud / 100, s.humidity / 100, s.wind / 25],
  constant = mean(train.map((s) => s.usable));
const table = Array.from({ length: 5 }, (_, i) => {
  const a = train.filter((s) => Math.min(4, Math.floor(s.cloud / 20)) === i);
  return (1 + a.reduce((n, s) => n + s.usable, 0)) / (2 + a.length);
});
const predict = (s) => ({
  constant,
  logit: 1 / (1 + Math.exp(-x(s).reduce((n, v, i) => n + v * w[i], 0))),
  table: table[Math.min(4, Math.floor(s.cloud / 20))],
});
for (let i = 0; i < 160; i++)
  for (const s of train) {
    const d = s.usable - predict(s).logit;
    x(s).forEach((v, j) => (w[j] += 0.025 * d * v));
  }
const scores = (a) =>
  Object.fromEntries(
    Object.keys(predict(a[0])).map((k) => [
      k,
      mean(a.map((s) => (predict(s)[k] - s.usable) ** 2)),
    ]),
  );
const development = scores(dev),
  selected = Object.keys(development).sort(
    (a, b) => development[a] - development[b],
  )[0],
  evaluation = scores(test);
const model = {
  version: selected + "-2",
  selected,
  constant,
  table,
  w,
  features: ["1", "cloud/100", "humidity/100", "wind/25"],
  alternative: "cloud quintile-width bands, add one per class",
  split: ["1-75", "76-90", "91-120"],
  seed: "fixed archive order",
  command: "npm run train",
  development,
  evaluation,
  brier: evaluation[selected],
  trainingRows: train.length,
};
fs.writeFileSync("data/model.json", JSON.stringify(model, null, 2));
fs.writeFileSync(
  "data/calibration.json",
  JSON.stringify(test.map((s) => ({ id: s.id, y: s.usable, ...predict(s) }))),
);
console.log(model);
