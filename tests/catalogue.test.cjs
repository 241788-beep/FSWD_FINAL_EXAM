const { test } = require("node:test"),
  assert = require("node:assert/strict");
const { sky, search, validate, infer } = require("../dist/sky");
test("active catalogue fits assessed limits and produces a feasible network", () => {
  validate(sky);
  const p = search(sky);
  assert(
    p.cost <= sky.budget && p.sites.length > 0 && p.sites.length <= sky.limit,
  );
  assert(Number.isFinite(p.score));
  const a = infer(sky, []);
  assert(Math.abs(a.reduce((n, h) => n + h.p, 0) - 1) < 1e-6);
});
