import { readFileSync } from "node:fs";
import { BadRequestException } from "@nestjs/common";
export type Station = {
  id: string;
  x: number;
  y: number;
  zone: string;
  cost: number;
  clock: number;
  cloud: number;
  humidity: number;
  wind: number;
  q?: number;
};
export type Body = {
  id: string;
  centre: number;
  radius: number;
  weight: number;
};
export type Sky = {
  speed: number;
  budget: number;
  limit: number;
  stations: Station[];
  hypotheses: Body[];
};
export type Report = {
  station: string;
  kind: "HIT" | "MISS" | "CLOUD";
  start?: number;
  end?: number;
  revision: number;
};
export const read = (name: string) =>
  JSON.parse(readFileSync("data/" + name + ".json", "utf8"));
export function validate(w: Sky) {
  const check = (ok: any, label: string) => {
    if (!ok) throw new BadRequestException("Invalid catalogue input: " + label);
  };
  check(w && typeof w === "object", "catalogue");
  check(Number.isFinite(w.speed) && w.speed > 0, "speed");
  check(Number.isFinite(w.budget) && w.budget > 0, "budget");
  check(Number.isInteger(w.limit) && w.limit >= 1 && w.limit <= 6, "limit");
  for (const [a, min, max, key] of [
    [w.stations, 6, 18, "stations"],
    [w.hypotheses, 3, 10, "hypotheses"],
  ] as const) {
    check(Array.isArray(a) && a.length >= min && a.length <= max, key);
    const ids = new Set();
    for (const r of a) {
      check(
        typeof r?.id === "string" && r.id.trim() && !ids.has(r.id),
        key + " id " + r?.id,
      );
      ids.add(r.id);
    }
  }
  for (const r of w.stations) {
    for (const k of [
      "x",
      "y",
      "clock",
      "cloud",
      "humidity",
      "wind",
      "cost",
    ] as const)
      check(Number.isFinite(r[k]), r.id + " " + k);
    check(typeof r.zone === "string" && r.zone.trim(), r.id + " zone");
    check(r.cost > 0, r.id + " cost");
    check(r.cloud >= 0 && r.cloud <= 100, r.id + " cloud");
    check(r.humidity >= 0 && r.humidity <= 100, r.id + " humidity");
    check(r.wind >= 0, r.id + " wind");
  }
  check(
    w.stations.some((r) => r.cost <= w.budget),
    "no affordable station",
  );
  for (const h of w.hypotheses) {
    check(Number.isFinite(h.centre), h.id + " centre");
    for (const k of ["weight", "radius"] as const)
      check(Number.isFinite(h[k]) && h[k] > 0, h.id + " " + k);
  }
  return w;
}
export const sky: Sky = validate(
  process.env.UMBRA_SKY_FILE
    ? JSON.parse(readFileSync(process.env.UMBRA_SKY_FILE, "utf8"))
    : read("sky"),
);
export const ascii = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
export const model = read("model");
export function probability(s: Station) {
  if (model.selected === "constant") return Number(model.constant);
  if (model.selected === "table")
    return Number(model.table[Math.min(4, Math.floor(s.cloud / 20))]);
  const x = [1, s.cloud / 100, s.humidity / 100, s.wind / 25];
  const z = x.reduce((a, b, i) => a + b * model.w[i], 0);
  return 1 / (1 + Math.exp(-z));
}
export function chord(s: Station, h: Body, v: number) {
  const square = h.radius ** 2 - (s.y - h.centre) ** 2;
  if (square <= 0) return null;
  const half = Math.sqrt(square);
  return {
    start: Math.round((1000 * (s.x - half)) / v),
    end: Math.round((1000 * (s.x + half)) / v),
  };
}
export function evaluate(world: Sky, ids: string[]) {
  const sites = world.stations
    .filter((s) => ids.includes(s.id))
    .sort((a, b) => ascii(a.id, b.id));
  const cost = sites.reduce((n, s) => n + s.cost, 0);
  if (
    !sites.length ||
    sites.length !== ids.length ||
    cost > world.budget ||
    sites.length > world.limit
  )
    throw new BadRequestException("Invalid deployment");
  const rawTotal = world.hypotheses.reduce((n, h) => n + h.weight, 0);
  const scale = Math.max(...world.hypotheses.map((h) => h.weight));
  const total = world.hypotheses.reduce((n, h) => n + h.weight / scale, 0);
  const prior = (h: Body) => h.weight / scale / total;
  let score = 0;
  const pairs = [];
  for (const a of world.hypotheses)
    for (const b of world.hypotheses) {
      if (a.id >= b.id) continue;
      const distinguishing = sites.filter(
        (s) => !!chord(s, a, world.speed) !== !!chord(s, b, world.speed),
      );
      const zones: Record<string, number> = Object.create(null);
      for (const s of distinguishing)
        zones[s.zone] = Math.max(zones[s.zone] ?? 0, s.q ?? probability(s));
      const p = 1 - Object.values(zones).reduce((m, q) => m * (1 - q), 1);
      const gain =
        Number.isFinite(rawTotal ** 2) && rawTotal ** 2 > 1e-280
          ? (p * a.weight * b.weight) / (rawTotal * rawTotal)
          : p * prior(a) * prior(b);
      pairs.push({
        left: a.id,
        zones,
        p,
        right: b.id,
        sites: distinguishing.map((s) => s.id),
        gain,
      });
      score += gain;
    }
  return { sites: sites.map((s) => s.id), cost, score, pairs };
}
export function search(world: Sky, excluded: string[] = []) {
  const pool = world.stations.filter((s) => !excluded.includes(s.id));
  const plans: { score: number; cost: number; sites: string[] }[] = [];
  let max = -Infinity;
  function visit(i: number, ids: string[], cost: number) {
    if (ids.length) {
      const { score, sites } = evaluate(world, ids);
      plans.push({ score, cost, sites });
      max = Math.max(max, score);
    }
    if (ids.length === world.limit) return;
    for (let j = i; j < pool.length; j++) {
      const s = pool[j];
      if (cost + s.cost <= world.budget)
        visit(j + 1, [...ids, s.id], cost + s.cost);
    }
  }
  visit(0, [], 0);
  const best = plans
    .filter((p) => max - p.score <= 1e-9)
    .sort(
      (a, b) =>
        a.cost - b.cost ||
        a.sites.length - b.sites.length ||
        ascii(a.sites.join("\0"), b.sites.join("\0")),
    )[0];
  if (!best) throw new BadRequestException("No affordable deployment remains");
  return { ...evaluate(world, best.sites), examined: plans.length };
}
export function infer(world: Sky, reports: Report[]) {
  const rows = world.hypotheses.map((h) => {
    let logWeight = Math.log(h.weight);
    const factors = reports.map((r) => {
      const station = world.stations.find((s) => s.id === r.station)!;
      const prediction = chord(station, h, world.speed);
      let logFactor = 0;
      if (r.kind === "HIT" && prediction) {
        const a = r.start! - station.clock - prediction.start,
          b = r.end! - station.clock - prediction.end;
        logFactor = Math.log(0.98) + -(a * a + b * b) / (2 * 200 ** 2);
      } else if (r.kind === "HIT") logFactor = Math.log(0.02);
      else if (r.kind === "MISS")
        logFactor = Math.log(prediction?.start != null ? 0.02 : 0.98);
      logWeight += logFactor;
      const likelihood = Math.exp(logFactor);
      return {
        station: r.station,
        likelihood,
        logFactor,
        prediction,
        corrected:
          r.kind === "HIT"
            ? [r.start! - station.clock, r.end! - station.clock]
            : r.kind,
      };
    });
    return { ...h, logWeight, factors };
  });
  const peak = Math.max(...rows.map((r) => r.logWeight));
  const scaled = rows.map((r) => ({
    ...r,
    value: Math.exp(r.logWeight - peak),
  }));
  const sum = scaled.reduce((a, h) => a + h.value, 0);
  return scaled
    .map((h) => ({ ...h, p: h.value / sum }))
    .sort((a, b) => b.p - a.p || ascii(a.id, b.id));
}
