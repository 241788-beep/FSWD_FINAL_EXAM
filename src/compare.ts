import { BadRequestException } from "@nestjs/common";
import { ascii, evaluate, search } from "./sky";
import { opening, State, view } from "./night";
export function compare(
  exclude: string[],
  extra: number,
  s: State = opening(),
) {
  if (![0, 1].includes(extra))
    throw new BadRequestException("Invalid budget adjustment");
  const world = { ...s.world, budget: s.world.budget + extra };
  function policy(min: number) {
    let left = world.budget;
    const ids: string[] = [];
    for (const r of [...world.stations].sort(
      (a, b) => b.q! - a.q! || ascii(a.id, b.id),
    )) {
      if (ids.length === world.limit) break;
      if (exclude.includes(r.id) || r.cost > left || r.q! <= min) continue;
      ids.push(r.id);
      left -= r.cost;
    }
    return ids.length
      ? evaluate(world, ids)
      : { sites: [], cost: 0, score: 0, pairs: [] };
  }
  const optimum = search(world, exclude),
    greedy = policy(-1);
  return {
    budget: world.budget,
    excluded: exclude.filter(Boolean),
    model: s.model.version,
    constantModel: "constant-2",
    constantProbability: s.model.constant,
    optimum,
    greedy,
    threshold: policy(0.7),
    constant: search(
      {
        ...world,
        stations: world.stations.map((r) => ({ ...r, q: s.model.constant })),
      },
      exclude,
    ),
    difference: optimum.score - greedy.score,
  };
}
export function review(s: State, omit?: string) {
  const {
    posterior: ranking,
    clear,
    verdict,
  } = view({
    ...s,
    reports:
      omit === "*"
        ? s.reports.map(({ station, revision }) => ({
            station,
            revision,
            kind: "CLOUD" as const,
          }))
        : s.reports.filter((r) => r.station !== omit),
  });
  return { ranking, clear, verdict };
}
