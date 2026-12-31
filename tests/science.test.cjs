process.env.UMBRA_SKY_FILE = require("node:path").join(
  __dirname,
  "fixtures",
  "sky.json",
);
const test = require("node:test"),
  assert = require("node:assert/strict"),
  { sky, chord, validate, search, evaluate, infer } = require("../dist/sky"),
  { decide, opening, view } = require("../dist/night");
const disk = { centre: 0, radius: 1 },
  point = { x: 0, y: 1 };
test("tangent is clear", () => assert.equal(chord(point, disk, 1), null));
test("half rounds up", () =>
  assert.equal(
    chord({ x: 0, y: 0 }, { ...disk, radius: 1.5 }, 1000).start,
    -1,
  ));
test("submillisecond interior", () =>
  assert.ok(chord({ ...point, y: 0.99999999 }, disk, 1000)));
for (const [key, value] of Object.entries({
  cost: 0,
  wind: -1,
  cloud: 101,
  humidity: null,
  x: Infinity,
  id: "Bannu",
}))
  test("reject " + key, () => {
    const w = structuredClone(sky);
    w.stations[0][key] = value;
    assert.throws(() => validate(w));
  });
test("no selection", () =>
  assert.throws(() =>
    search(
      sky,
      sky.stations.map((s) => s.id),
    ),
  ));
test("zone maximum", () => {
  const w = opening().world;
  for (const s of w.stations) {
    s.zone = "a";
    s.q = 0.6;
  }
  assert(
    evaluate(w, ["Bannu", "Chitral", "Dadu"]).pairs.every((p) => p.p <= 0.6),
  );
});
test("extreme contacts", () => {
  const a = infer(
    { ...sky, hypotheses: sky.hypotheses.map((h) => ({ ...h, radius: 20 })) },
    [{ station: "Gul", kind: "HIT", start: 59000, end: 60000 }],
  );
  assert(Math.abs(a.reduce((s, h) => s + h.p, 0) - 1) < 1e-9);
});
const act = (s, c) =>
  decide(
    s,
    { ...c, version: s.version },
    c.action === "report" ? "observer" : "director",
  );
const live = act(act(opening(), { action: "plan", sites: ["Gul", "Dadu"] }), {
  action: "lock",
});
for (const [name, c] of Object.entries({
  early: { action: "seal" },
  skip: { action: "report", station: "Gul", kind: "MISS", revision: 2 },
  extra: {
    action: "report",
    station: "Gul",
    kind: "MISS",
    revision: 1,
    start: 0,
  },
  equal: {
    action: "report",
    station: "Gul",
    kind: "HIT",
    revision: 1,
    start: 0,
    end: 0,
  },
  undeployed: { action: "report", station: "Bannu", kind: "MISS", revision: 1 },
}))
  test(name, () => assert.throws(() => act(live, c)));
test("Meridian checkpoint and verdict", () => {
  let s = opening();
  for (const c of require("../data/meridian.json")) {
    s = act(s, c);
    if (s.version === 4)
      assert(Math.abs(view(s).posterior[0].p - 0.601428) < 1e-6);
  }
  assert.equal(view(s).verdict, "H4");
  assert.deepEqual(
    view(s).posterior[0].factors.find((f) => f.station === "Gul").corrected,
    [-1375, 1125],
  );
});
const { oracle } = require("../scripts/experiment.cjs");
let seed = 241788;
const rng = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
for (let i = 0; i < 10; i++)
  test("seed 241788 instance " + i, () => {
    const w = {
      ...sky,
      stations: sky.stations
        .slice(0, 6)
        .map((s) => ({ ...s, q: rng(), y: 24 * rng() - 12 })),
      limit: 3,
      budget: 8,
    };
    const a = search(w),
      b = oracle(w)[0];
    assert.deepEqual(a.sites, b.sites);
    assert(Math.abs(a.score - b.score) < 1e-12);
  });
test("independent direct Meridian product", () => {
  const readings = [
    ["Bannu"],
    ["Dadu", -1490, 10],
    ["Gul", -1375, 1125],
    ["Jhelum", -240, 1240],
    ["Kaghan"],
  ];
  const a = sky.hypotheses.map((h) =>
    readings.reduce((p, [site, t, u]) => {
      const { x, y } = sky.stations.find((s) => s.id === site);
      const d = Math.abs(y - h.centre);
      if (t === undefined) return p * (d < h.radius ? 0.02 : 0.98);
      if (d >= h.radius) return p * 0.02;
      const l = Math.sqrt((h.radius - d) * (h.radius + d));
      return (
        p *
        0.98 *
        Math.exp(
          -(
            (t - Math.floor(125 * (x - l) + 0.5)) ** 2 +
            (u - Math.floor(125 * (x + l) + 0.5)) ** 2
          ) / 80000,
        )
      );
    }, h.weight),
  );
  const result = view(require("../data/meridian.json").reduce(act, opening()));
  const total = a.reduce((n, v) => n + v, 0);
  a.forEach((v, i) =>
    assert(
      Math.abs(
        v / total -
          result.posterior.find((h) => h.id === sky.hypotheses[i].id).p,
      ) < 1e-12,
    ),
  );
});
test("very large weights have finite pair scores", () => {
  const w = structuredClone(sky);
  w.hypotheses.forEach((h) => (h.weight *= 1e306));
  assert(Math.abs(search(w).score - search(sky).score) < 1e-12);
});
test("all-cloud comparison preserves neutral factors and source readings", () => {
  const s = require("../data/meridian.json").reduce(act, opening()),
    r = require("../dist/compare").review(s, "*");
  assert.equal(r.clear, 0);
  assert.equal(r.verdict, "Inconclusive");
  assert.equal(r.ranking[0].factors.length, 5);
  assert(r.ranking.every((h) => h.factors.every((f) => f.likelihood === 1)));
  assert.equal(view(s).clear, 5);
});
test("empty weather threshold gives no deployment", () => {
  const s = opening();
  s.world.stations.forEach((st) => (st.q = 0.7));
  assert.equal(
    require("../dist/compare").compare([], 0, s).threshold.sites.length,
    0,
  );
});
test("identical contact predictions preserve prior odds", () => {
  const w = structuredClone(sky);
  w.hypotheses = [
    { id: "B", centre: 0, radius: 10, weight: 1 },
    { id: "A", centre: 0, radius: 10, weight: 3 },
    { id: "C", centre: 30, radius: 2, weight: 1 },
  ];
  const r = infer(w, [
    { station: "Gul", kind: "HIT", start: -1325, end: 1175, revision: 1 },
  ]);
  assert.equal(r.length, 3);
  assert(Math.abs(r[0].p / r[1].p - 3) < 1e-10);
});
test("version nine remains immutable", () => {
  const s = require("../data/meridian.json").reduce(act, opening());
  assert.throws(
    () =>
      act(s, {
        action: "report",
        station: "Bannu",
        revision: 2,
        kind: "CLOUD",
      }),
    /unavailable/,
  );
});
