const { opening } = require("../dist/night"),
  { search } = require("../dist/sky");
function oracle(w) {
  const plans = [],
    hs = w.hypotheses,
    total = hs.reduce((s, h) => s + h.weight, 0);
  for (let mask = 1; mask < 2 ** w.stations.length; mask++) {
    const a = w.stations.filter((s, i) => mask & (1 << i)),
      cost = a.reduce((n, s) => n + s.cost, 0);
    if (cost > w.budget || a.length > w.limit) continue;
    let score = 0;
    for (let i = 0; i < hs.length; i++)
      for (let j = 0; j < i; j++) {
        let miss = 1;
        for (const z of new Set(a.map((s) => s.zone))) {
          const qs = a
            .filter((s) => {
              const hit = (h) =>
                s.y > h.centre - h.radius && s.y < h.centre + h.radius;
              return s.zone === z && hit(hs[i]) !== hit(hs[j]);
            })
            .map((s) => s.q);
          miss *= 1 - Math.max(0, ...qs);
        }
        score += (1 - miss) * (hs[i].weight / total) * (hs[j].weight / total);
      }
    plans.push({ sites: a.map((s) => s.id).sort(), score, cost });
  }
  const max = Math.max(...plans.map((p) => p.score));
  return plans.sort((a, b) =>
    max - a.score <= 1e-9 && max - b.score <= 1e-9
      ? a.cost - b.cost ||
        a.sites.length - b.sites.length ||
        (a.sites.join() < b.sites.join() ? -1 : 1)
      : b.score - a.score,
  );
}
module.exports = { oracle };
if (require.main === module) {
  const w = opening().world;
  const small = {
    ...w,
    limit: 2,
    budget: 2,
    stations: w.stations.slice(0, 6).map((s, i) => ({
      ...s,
      cost: 1,
      zone: "W",
      y: [-8, -10, -17, 17, 18, 19][i],
    })),
  };
  const moved = structuredClone(small);
  moved.stations[1].zone = "N";
  const big = {
    ...w,
    budget: 100,
    limit: 6,
    stations: Array.from({ length: 18 }, (_, i) => ({
      ...w.stations[i % 12],
      id: "S" + i,
    })),
    hypotheses: Array.from({ length: 10 }, (_, i) => ({
      ...w.hypotheses[i % 7],
      id: "H" + i,
    })),
  };
  const t = performance.now(),
    best = search(big),
    ms = performance.now() - t;
  console.log(
    JSON.stringify(
      {
        small,
        change: "Bannu to N",
        same: oracle(small),
        different: oracle(moved),
        large: { ms, examined: best.examined },
        reference: oracle(w)[0],
      },
      null,
      2,
    ),
  );
}
