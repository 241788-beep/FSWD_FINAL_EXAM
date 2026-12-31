import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from "@nestjs/common";
import {
  IsInt,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  ArrayMaxSize,
  IsArray,
  Min,
  Max,
  Length,
} from "class-validator";
import {
  sky,
  Sky,
  model,
  probability,
  chord,
  evaluate,
  infer,
  Report,
} from "./sky";
export class Command {
  @Matches(/^[A-Za-z0-9_-]{1,80}$/) key!: string;
  @IsInt() @Min(0) version!: number;
  @IsIn(["plan", "lock", "report", "seal"]) action!: string;
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(12)
  @IsString({ each: true })
  sites?: string[];
  @IsOptional() @IsString() station?: string;
  @IsOptional() @IsIn(["HIT", "MISS", "CLOUD"]) kind?: Report["kind"];
  @IsOptional() @IsInt() @Min(1) revision?: number;
  @IsOptional() @IsInt() @Min(-60000) @Max(60000) start?: number;
  @IsOptional() @IsInt() @Min(-60000) @Max(60000) end?: number;
}
export class Login {
  @IsIn(["director", "observer", "analyst"]) name!: string;
  @IsString() @Length(8, 120) password!: string;
}
export type State = {
  world: Sky;
  model: typeof model;
  catalogue: string;
  release: string;
  phase: string;
  version: number;
  sites: string[];
  reports: Report[];
};
import { createHash } from "node:crypto";
export const release = process.env.RELEASE_ID || "umbra-2.0";
export const opening = (): State => ({
  world: {
    ...sky,
    stations: sky.stations.map((s) => ({ ...s, q: probability(s) })),
  },
  model,
  release,
  catalogue: createHash("sha256").update(JSON.stringify(sky)).digest("hex"),
  phase: "Draft",
  version: 0,
  sites: [],
  reports: [],
});
export function decide(before: State, c: Command, actor: string): State {
  if (actor !== (c.action === "report" ? "observer" : "director"))
    throw new ForbiddenException();
  const required =
    c.action === "plan"
      ? ["sites"]
      : c.action === "report"
        ? [
            "station",
            "kind",
            "revision",
            ...(c.kind === "HIT" ? ["start", "end"] : []),
          ]
        : [];
  const fields = Object.entries(c).filter(
    ([k, v]) => v !== undefined && !["action", "version", "key"].includes(k),
  );
  if (
    fields.length !== required.length ||
    fields.some(([k, v]) => !required.includes(k) || v == null)
  )
    throw new BadRequestException("Incorrect payload for " + c.action);
  if (c.version !== before.version)
    throw new ConflictException("Campaign changed");
  const state = structuredClone(before);
  if (c.action === "plan" && state.phase === "Draft") {
    state.sites = evaluate(state.world, c.sites ?? []).sites;
  } else if (
    c.action === "lock" &&
    state.sites.length &&
    state.phase === "Draft"
  ) {
    state.phase = "Live";
  } else if (c.action === "report" && state.phase === "Live") {
    if (
      !c.station ||
      !state.sites.includes(c.station) ||
      !c.kind ||
      !c.revision
    )
      throw new BadRequestException("Invalid observation");
    if (
      c.kind === "HIT" &&
      (c.start == null || c.end == null || c.end <= c.start)
    )
      throw new BadRequestException("Invalid contacts");
    const prior = state.reports.find((r) => r.station === c.station);
    if ((prior?.revision ?? 0) + 1 !== c.revision)
      throw new ConflictException("Revision conflict");
    state.reports = state.reports.filter((r) => r.station !== c.station);
    state.reports.push({
      station: c.station,
      kind: c.kind,
      revision: c.revision,
      start: c.start,
      end: c.end,
    });
  } else if (
    c.action === "seal" &&
    state.phase === "Live" &&
    state.reports.length === state.sites.length
  ) {
    state.phase = "Sealed";
  } else throw new ConflictException("Action unavailable");
  state.version++;
  return state;
}
export function view(s: State) {
  const posterior = infer(s.world, s.reports);
  const clear = s.reports.filter((r) => r.kind !== "CLOUD").length;
  return {
    ...s,
    plan: s.sites.length ? evaluate(s.world, s.sites) : null,
    posterior,
    clear,
    verdict:
      clear >= 2 && posterior[0].p >= 0.8 ? posterior[0].id : "Inconclusive",
  };
}
