import React, {
  useState,
  useEffect,
  useMemo,
  createContext,
  useContext,
} from "react";
import { createRoot } from "react-dom/client";
import calibration from "../data/calibration.json";
import {
  useLocation,
  useNavigate,
  HashRouter,
  Routes,
  Route,
  NavLink,
} from "react-router-dom";
import { Provider, useSelector, useDispatch } from "react-redux";
import { configureStore, createSlice } from "@reduxjs/toolkit";
import "bootstrap/dist/css/bootstrap.min.css";
import "./style.css";
const api = async (path, body) => {
  const r = await fetch("/" + path, {
    signal: AbortSignal.timeout(8000),
    method: body ? "POST" : "GET",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + sessionStorage.token,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await r.json().catch(() => ({ message: "Service unavailable" }));
  if (r.status === 401 && path !== "login")
    window.dispatchEvent(new Event("expired"));
  if (!r.ok)
    throw Object.assign(Error(data.message || r.statusText), {
      status: r.status,
    });
  return data;
};
const selection = createSlice({
  name: "selection",
  initialState: [],
  reducers: {
    toggle: (list, { payload: s }) =>
      list.includes(s) ? list.filter((i) => i !== s) : [...list, s],
    set: (_, a) => a.payload,
  },
});
const store = configureStore({ reducer: selection.reducer });
const Night = createContext(null);
const pct = (n) =>
  (n > 0 && n < 0.0001 ? (100 * n).toPrecision(3) : (100 * n).toFixed(2)) + "%";
function useNight(id, at) {
  const [night, set] = useState(null),
    [error, fail] = useState("");
  const refresh = () =>
    api("api/night/" + id + at)
      .then((s) => {
        set((old) =>
          !old ||
          old.version < s.version ||
          (old.version === 0 && old.catalogue !== s.catalogue)
            ? s
            : old,
        );
        fail("");
      })
      .catch((e) => fail(e.message));
  useEffect(() => {
    set(null);
    refresh();
    if (at) return;
    const t = setInterval(refresh, 3000);
    return () => clearInterval(t);
  }, [id]);
  return { night, error, refresh, set };
}
function Login({ enter }) {
  const [name, user] = useState("director"),
    [password, pass] = useState(""),
    [error, msg] = useState("");
  async function login(e) {
    e.preventDefault();
    try {
      const info = await api("login", { name, password });
      sessionStorage.token = info.token;
      sessionStorage.role = info.role;
      enter(info.role);
    } catch (x) {
      msg(x.message);
    }
  }
  return (
    <main className="container auth">
      <small>OBSERVATION NETWORK / 01</small>
      <h1>Umbra</h1>
      <p>Track a moving shadow across the telescope network.</p>
      <form onSubmit={login}>
        <label>
          Console
          <select value={name} onChange={(e) => user(e.target.value)}>
            {["director", "observer", "analyst"].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <label>
          Password
          <input
            required
            type="password"
            value={password}
            onChange={(e) => pass(e.target.value)}
          />
        </label>
        <button>Sign in</button>
        <p role="alert">{error}</p>
      </form>
    </main>
  );
}
const interval = (p) => (p ? p.start + " … " + p.end + " ms" : "MISS");
function SkyMap({ world, ids, h }) {
  const [time, move] = useState(0),
    [playing, play] = useState(false),
    [focus, inspect] = useState(world.stations[0].id);
  const { night } = useContext(Night),
    s = world.stations.find((a) => a.id === focus),
    r = night.reports.find((a) => a.station === focus),
    p = s.predictions[world.hypotheses.indexOf(h)];
  const X = Math.max(1, ...world.stations.map((a) => Math.abs(a.x))) + h.radius,
    Y = Math.max(
      1,
      ...world.stations.map((a) => Math.abs(a.y)),
      Math.abs(h.centre) + h.radius,
    ),
    k = Math.min(254 / X, 152 / Y),
    max = Math.ceil((X * 1000) / world.speed);
  useEffect(() => {
    if (playing) {
      const t = setInterval(
        () =>
          move((x) =>
            x >= max ? -max : x + Math.max(1, Math.round(max / 110)),
          ),
        40,
      );
      return () => clearInterval(t);
    }
  }, [playing, max]);
  return (
    <>
      <svg viewBox="0 0 660 378" aria-label="Network geometry in kilometres">
        <defs>
          <radialGradient id="disk">
            <stop stopColor="#091422" />
            <stop offset="1" stopColor="#42e8c4" stopOpacity=".32" />
          </radialGradient>
        </defs>
        <rect width="660" height="378" rx="16" fill="#101e33" />
        <rect
          y={183 - k * (h.centre + h.radius)}
          width="660"
          height={2 * k * h.radius}
          fill="#17364a"
        />
        {[-1, -0.5, 0, 0.5, 1].map((i) => (
          <g key={i}>
            <path
              d={
                "M36 " +
                (183 - i * Y * k) +
                "H645 M" +
                (330 + i * X * k) +
                " 12V345"
              }
              stroke="#69849b"
              opacity=".5"
              strokeDasharray={i ? "3 6" : ""}
            />
            <text x="3" y={187 - i * Y * k}>
              {+(i * Y).toFixed(1)}
            </text>
            <text x={330 + i * X * k} y="364">
              {+(i * X).toFixed(1)}
            </text>
          </g>
        ))}
        <text x="4" y="18">
          y km
        </text>
        <text x="610" y="365">
          x km
        </text>
        <circle
          cx={330 + (k * world.speed * time) / 1000}
          cy={183 - k * h.centre}
          r={h.radius * k}
          fill="url(#disk)"
          stroke="#73efd3"
          strokeWidth="2"
        />
        {world.stations.map((a) => (
          <g
            key={a.id}
            role="button"
            tabIndex="0"
            aria-label={"Inspect " + a.id}
            onKeyDown={(e) => e.key === "Enter" && inspect(a.id)}
            onClick={() => inspect(a.id)}
            transform={
              "translate(" + (330 + k * a.x) + "," + (183 - k * a.y) + ")"
            }
          >
            <circle
              r={a.id === focus ? 8 : 5}
              stroke={a.id === focus ? "#7de3d1" : "#091422"}
              strokeWidth="3"
              fill={ids.includes(a.id) ? "#ffbb63" : "white"}
            />
            <text
              x={a.x < 0 ? -12 : 12}
              textAnchor={a.x < 0 ? "end" : "start"}
              y="4"
            >
              {a.id}
            </text>
          </g>
        ))}
      </svg>
      <div className="d-flex align-items-center gap-2">
        <button onClick={() => play(!playing)}>
          {playing ? "Pause" : "Play"}
        </button>
        <input
          className="flex-grow-1"
          aria-label="Network time in ms"
          type="range"
          min={-max}
          max={max}
          value={time}
          onChange={(e) => move(+e.target.value)}
        />
        {time} ms
      </div>
      <div className="panel">
        <select
          aria-label="Inspect station"
          value={focus}
          onChange={(e) => inspect(e.target.value)}
        >
          {world.stations.map((a) => (
            <option key={a.id}>{a.id}</option>
          ))}
        </select>{" "}
        {s.cost} credits · {pct(s.q)} usable · ({s.x}, {s.y}) km
        <br />
        {h.id} network prediction · {interval(p)}{" "}
        {p &&
          " · " +
            (2000 * Math.sqrt(h.radius ** 2 - (s.y - h.centre) ** 2)) /
              world.speed +
            " ms duration"}
        <br />
        Latest ·{" "}
        {r
          ? r.kind + " " + (r.kind === "HIT" ? interval(r) + " local" : "")
          : night.sites.includes(focus)
            ? "Pending"
            : "Undeployed"}
        <br />
        Cloud {s.cloud}% · RH {s.humidity}% · Wind {s.wind} m/s
      </div>
    </>
  );
}
function Delta({ a, b }) {
  if (!a || !b) return null;
  if (!a.sites.length)
    return <p>No deployment. No candidate pair is distinguished.</p>;
  const changes = a.pairs
    .map((p, i) => ({ ...p, d: p.gain - (b.pairs[i]?.gain || 0) }))
    .sort((x, y) => Math.abs(y.d) - Math.abs(x.d));
  return (
    <details>
      <summary>
        Δ {(a.score - b.score).toFixed(8)} · {a.cost - b.cost} credits · largest
        pair {changes[0]?.left}/{changes[0]?.right}
      </summary>
      {changes.map((p) => (
        <div key={p.left + p.right}>
          {p.left}/{p.right} · Δ {p.d.toFixed(7)} ·{" "}
          {p.sites.join(", ") || "indistinguishable"} ·{" "}
          {Object.entries(p.zones)
            .map(([z, q]) => z + " " + pct(q))
            .join(" ")}
        </div>
      ))}
    </details>
  );
}
function Planner() {
  const { id, world, night, command, role, run } = useContext(Night);
  const ids = useSelector((x) => x),
    dispatch = useDispatch();
  const [which, pick] = useState(0),
    [result, show] = useState(null),
    [excluded, omit] = useState([]);
  const [comparison, compare] = useState(null),
    [base, baseline] = useState(null);
  useEffect(() => {
    run(async () =>
      baseline((await api("api/compare?campaign=" + id)).optimum),
    );
  }, [id]);
  useEffect(() => {
    let live = true;
    show(null);
    if (ids.length && ids.length <= world.limit && cost <= world.budget)
      api(
        "api/score?campaign=" +
          id +
          "&sites=" +
          encodeURIComponent(ids.join(",")),
      )
        .then((r) => live && show(r))
        .catch(() => {});
    return () => {
      live = false;
    };
  }, [ids]);
  const cost = useMemo(
    () =>
      world.stations
        .filter((s) => ids.includes(s.id))
        .reduce((v, s) => v + s.cost, 0),
    [world, ids],
  );
  useEffect(() => {
    compare(null);
  }, [excluded]);
  const choose = (sites) => dispatch(selection.actions.set(sites));
  return (
    <div className="row g-4">
      <section className="col-lg-7">
        <h2>Shadow track</h2>
        <div>
          {world.hypotheses.map((h, i) => (
            <button
              key={h.id}
              aria-pressed={i === which}
              onClick={() => pick(i)}
            >
              {h.id}
            </button>
          ))}
        </div>
        <SkyMap world={world} ids={ids} h={world.hypotheses[which]} />
        <p>
          Amber marks the preview. The band shows the path. Select a station to
          inspect it.
        </p>
        <div className="panel">
          <div className="row">
            <div className="col">
              <small>UNSAVED PREVIEW</small>
              <p>
                {ids.join(", ") || "Empty"} · {result?.score.toFixed(7) ?? "—"}
              </p>
            </div>
            <div className="col">
              <small>{night.phase === "Draft" ? "SAVED" : "LOCKED"}</small>
              <p>
                {night.sites.join(", ") || "None"} ·{" "}
                {night.plan?.score.toFixed(7)}
              </p>
            </div>
          </div>
          {result && (
            <>
              Added{" "}
              {ids.filter((i) => !night.sites.includes(i)).join(", ") || "—"} ·
              Removed{" "}
              {night.sites.filter((i) => !ids.includes(i)).join(", ") || "—"}
              <Delta a={result} b={night.plan} />
            </>
          )}
          {base && (
            <div>
              Original optimum · {base.sites.join(", ")} ·{" "}
              {base.score.toFixed(7)} · {base.examined} plans ·{" "}
              {world.budget - base.cost} unused
              <Delta a={result} b={base} />
            </div>
          )}
          <h3>
            {ids.length} / {world.limit} stations · {cost} / {world.budget}{" "}
            credits
          </h3>
          <button
            onClick={() =>
              run(async () => {
                const r = (
                  await api(
                    "api/compare?campaign=" +
                      id +
                      "&exclude=" +
                      encodeURIComponent(excluded.join(",")),
                  )
                ).optimum;
                choose(r.sites);
                show(r);
              })
            }
          >
            Optimise
          </button>
          <button
            onClick={() =>
              run(async () =>
                show(
                  await api(
                    "api/score?campaign=" +
                      id +
                      "&sites=" +
                      encodeURIComponent(ids.join(",")),
                  ),
                ),
              )
            }
          >
            Score
          </button>
          <button onClick={() => choose(night.sites)}>Use saved</button>
          {[0, 1].map((n) => (
            <button
              key={n}
              onClick={() =>
                run(async () =>
                  compare(
                    await api(
                      "api/compare?campaign=" +
                        id +
                        "&extra=" +
                        n +
                        "&exclude=" +
                        encodeURIComponent(excluded.join(",")),
                    ),
                  ),
                )
              }
            >
              Compare at {world.budget + n} credits
            </button>
          ))}
          {comparison && (
            <div>
              <b>
                Budget {comparison.budget} · {comparison.model} · excluded{" "}
                {comparison.excluded.join(", ") || "none"}
              </b>
              {["optimum", "greedy", "threshold", "constant"].map((k) => (
                <div key={k}>
                  {k === "constant"
                    ? comparison.constantModel +
                      " (q=" +
                      pct(comparison.constantProbability) +
                      ")"
                    : k}{" "}
                  · {comparison[k].sites.join(", ")} ·{" "}
                  {comparison[k].score.toFixed(6)} · {comparison[k].cost}{" "}
                  credits {k === "threshold" && "(above 70%)"}
                  {comparison[k].examined && (
                    <div>
                      {comparison[k].examined} plans ·{" "}
                      {comparison.budget - comparison[k].cost} unused
                    </div>
                  )}
                  <Delta a={comparison[k]} b={base} />
                </div>
              ))}
            </div>
          )}
          {role === "director" && night.phase === "Draft" && (
            <>
              <button
                disabled={!result}
                onClick={() => command({ action: "plan", sites: ids })}
              >
                Save plan
              </button>
              <button
                disabled={!night.sites.length}
                onClick={() => command({ action: "lock" })}
              >
                Lock saved plan
              </button>
            </>
          )}
          {result && (
            <>
              <p>
                {result.sites.join(" · ")} / {result.score.toFixed(6)}
              </p>
              <details>
                <summary>Pair contributions</summary>
                {result.pairs.map((p) => (
                  <div key={p.left + p.right}>
                    {p.left} / {p.right} · {p.gain.toFixed(5)} ·{" "}
                    {p.sites.join(", ")} · {JSON.stringify(p.zones)}
                  </div>
                ))}
              </details>
            </>
          )}
        </div>
      </section>
      <section className="col-lg-5">
        <h2>Station selection</h2>
        <p>Exclude a station to rerun the search without it.</p>
        <div className="table-responsive">
          <table>
            <thead>
              <tr>
                <th>Use</th>
                <th>Site · network</th>
                <th>Zone</th>
                <th>Cost</th>
                <th>Clear</th>
                <th>Exclude</th>
              </tr>
            </thead>
            <tbody>
              {world.stations.map((s) => (
                <tr key={s.id}>
                  <td>
                    <input
                      aria-label={"Select " + s.id}
                      type="checkbox"
                      checked={ids.includes(s.id)}
                      onChange={() => dispatch(selection.actions.toggle(s.id))}
                    />
                  </td>
                  <td>
                    {s.id}
                    <br />
                    <small>{interval(s.predictions[which])}</small>
                  </td>
                  <td>{s.zone}</td>
                  <td>{s.cost}</td>
                  <td>{pct(s.p)}</td>
                  <td>
                    <input
                      aria-label={"Exclude " + s.id}
                      type="checkbox"
                      checked={excluded.includes(s.id)}
                      onChange={() =>
                        omit(
                          excluded.includes(s.id)
                            ? excluded.filter((x) => x !== s.id)
                            : [...excluded, s.id],
                        )
                      }
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          {world.model.version} · Brier {world.model.brier.toFixed(4)}
        </p>
        <Weather world={world} />
      </section>
    </div>
  );
}
function Capture() {
  const { night, role, command, world } = useContext(Night);
  const key = "draft:" + role + ":" + useContext(Night).id;
  const [draft, edit] = useState(() =>
    JSON.parse(sessionStorage.getItem(key) || "{}"),
  );
  const { site = "", kind = "MISS" } = draft;
  function save(d) {
    edit(d);
    sessionStorage.setItem(key, JSON.stringify(d));
  }
  const pick = (site) => save({ site }),
    select = (kind) => save({ ...draft, kind });
  const current = night.sites.includes(site) ? site : night.sites[0];
  const rev =
    (night.reports.find((r) => r.station === current)?.revision || 0) + 1;
  function submit(e) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    command({
      action: "report",
      station: current,
      kind,
      revision: rev,
      ...(kind === "HIT"
        ? { start: +form.get("start"), end: +form.get("end") }
        : {}),
    });
  }
  return (
    <>
      <h2>Observation console</h2>
      {!night.sites.length && <p>Waiting for the director to save a plan.</p>}
      {night.phase === "Live" && role === "observer" && (
        <form className="panel" onSubmit={submit}>
          <label>
            Station
            <select value={current} onChange={(e) => pick(e.target.value)}>
              {night.sites.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <label>
            Signal
            <select value={kind} onChange={(e) => select(e.target.value)}>
              {["HIT", "MISS", "CLOUD"].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          {kind === "HIT" &&
            ["start", "end"].map((x) => (
              <label key={x}>
                {x} (local ms)
                <input
                  name={x}
                  value={draft[x] ?? ""}
                  onChange={(e) => save({ ...draft, [x]: e.target.value })}
                  required
                  type="number"
                  min="-60000"
                  max="60000"
                />
              </label>
            ))}
          <small>
            Local draft · Check the latest revision below before submitting.
          </small>
          <button>Submit revision {rev}</button>
        </form>
      )}
      {night.sites.map((s) => {
        const r = night.reports.find((x) => x.station === s);
        return (
          <p key={s}>
            {s} / clock {world.stations.find((x) => x.id === s).clock} ms /{" "}
            {r ? r.kind + " v" + r.revision : "Pending"} {r?.start} {r?.end}
          </p>
        );
      })}
      {role === "director" && night.phase === "Live" && (
        <button
          disabled={night.reports.length !== night.sites.length}
          onClick={() => command({ action: "seal" })}
        >
          Seal campaign
        </button>
      )}
    </>
  );
}
function Weather({ world }) {
  const [site, pick] = useState(""),
    [zone, filter] = useState("");
  const a = calibration.filter(
    (r) =>
      (!site || r.id === site) &&
      (!zone || world.stations.some((s) => s.id === r.id && s.zone === zone)),
  );
  const avg = (rows, f) =>
    rows.length
      ? (rows.reduce((v, r) => v + f(r), 0) / rows.length).toFixed(4)
      : "—";
  return (
    <details>
      <summary>Forecast calibration · nights 91–120</summary>
      <select
        aria-label="Weather site"
        value={site}
        onChange={(e) => pick(e.target.value)}
      >
        <option value="">All sites</option>
        {world.stations.map((s) => (
          <option key={s.id}>{s.id}</option>
        ))}
      </select>
      <select
        aria-label="Weather zone"
        value={zone}
        onChange={(e) => filter(e.target.value)}
      >
        <option value="">All zones</option>
        {[...new Set(world.stations.map((s) => s.zone))].map((z) => (
          <option key={z}>{z}</option>
        ))}
      </select>
      {["constant", "logit", "table"].map((k) => (
        <div key={k}>
          <b>
            {k} · n={a.length} · Brier {avg(a, (r) => (r[k] - r.y) ** 2)} ·
            observed {avg(a, (r) => r.y)}
          </b>
          <table>
            <thead>
              <tr>
                <th>Band %</th>
                <th>n</th>
                <th>Mean q</th>
                <th>Usable</th>
              </tr>
            </thead>
            <tbody>
              {[0, 1, 2, 3, 4].map((i) => {
                const b = a.filter(
                  (r) => Math.min(4, Math.floor(5 * r[k])) === i,
                );
                return (
                  <tr key={i}>
                    <td>
                      {20 * i}–{20 * i + 20}
                    </td>
                    <td>{b.length}</td>
                    <td>{avg(b, (r) => r[k])}</td>
                    <td>{avg(b, (r) => r.y)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ))}
    </details>
  );
}
function Track({ h }) {
  const rows = h.factors,
    span = Math.max(
      1,
      ...rows
        .flatMap((f) => [
          ...(Array.isArray(f.corrected) ? f.corrected : []),
          f.prediction?.start || 0,
          f.prediction?.end || 0,
        ])
        .map(Math.abs),
    ),
    x = (t) => 370 + (245 * t) / span;
  if (!rows.length) return null;
  return (
    <figure>
      <svg
        viewBox={"0 0 660 " + (rows.length * 34 + 40)}
        aria-label="Network contact timeline"
      >
        <path d={"M370 5v" + rows.length * 34} stroke="#8294a4" />
        {rows.map((f, i) => (
          <g key={f.station} transform={"translate(0 " + (i * 34 + 15) + ")"}>
            <text x="4" y="5">
              {f.station}
            </text>
            {f.prediction && (
              <line
                x1={x(f.prediction.start)}
                x2={x(f.prediction.end)}
                y1="-4"
                y2="-4"
                stroke="#329e91"
                strokeWidth="4"
                strokeDasharray="6 3"
              />
            )}
            {Array.isArray(f.corrected) ? (
              <line
                x1={x(f.corrected[0])}
                x2={x(f.corrected[1])}
                y1="5"
                y2="5"
                stroke="#ce8834"
                strokeWidth="5"
              />
            ) : (
              <text x="85" y="6">
                {f.corrected}
              </text>
            )}
          </g>
        ))}
        {[-span, 0, span].map((t) => (
          <text key={t} x={x(t)} textAnchor="middle" y={rows.length * 34 + 22}>
            {t} ms
          </text>
        ))}
      </svg>
      <figcaption>
        Solid lines show corrected HIT intervals. Dashed lines show predicted
        contacts for {h.id}.
      </figcaption>
    </figure>
  );
}
function Evidence() {
  const { id, night: s, run } = useContext(Night),
    [events, list] = useState([]),
    [omit, select] = useState(""),
    [review, set] = useState(null),
    [candidate, pick] = useState("");
  const url = "api/night/" + id;
  useEffect(() => {
    let live = true;
    run(async () => {
      const rows = await api(url + "/events?at=" + s.version);
      if (live) list(rows);
    });
    return () => {
      live = false;
    };
  }, [s.version]);
  useEffect(() => {
    let live = true;
    set(null);
    if (omit)
      run(async () => {
        const r = await api(
          url + "/review?at=" + s.version + "&omit=" + encodeURIComponent(omit),
        );
        if (live) set(r);
      });
    return () => {
      live = false;
    };
  }, [omit, s.version]);
  const download = useMemo(
    () =>
      URL.createObjectURL(
        new Blob(
          [JSON.stringify({ campaign: id, publication: s, journal: events })],
          { type: "application/json" },
        ),
      ),
    [s, events, id],
  );
  useEffect(() => () => URL.revokeObjectURL(download), [download]);
  const h = s.posterior.find((x) => x.id === candidate) || s.posterior[0];
  return (
    <div className="row g-4">
      <section className="col-lg-8">
        <h2>
          {id} · {s.phase} · v{s.version}
        </h2>
        <div className="panel">
          <small>
            {s.release} / {s.model.version} / {s.catalogue.slice(0, 12)}
          </small>
          <h3>
            Assessment · {s.verdict} · {s.clear} clear
          </h3>
          {s.verdict === "Inconclusive"
            ? "Support requires two clear readings and 80% probability."
            : "The leading model has radius " +
              s.posterior[0].radius +
              " km within this candidate family. This is an inference from the observations."}
        </div>
        <label>
          Temporary preview{" "}
          <select value={omit} onChange={(e) => select(e.target.value)}>
            <option value="">All evidence</option>
            <option value="*">All CLOUD</option>
            {s.reports.map((r) => (
              <option key={r.station} value={r.station}>
                Without {r.station}
              </option>
            ))}
          </select>
        </label>
        {review && (
          <h3 className="preview">
            Preview · {review.verdict} · {review.clear} clear · leader{" "}
            {review.ranking[0].id}
          </h3>
        )}
        {s.posterior.map((x) => (
          <div key={x.id}>
            <b>
              {x.id} · {pct(x.p)}
            </b>{" "}
            · centre {x.centre} km · radius {x.radius} km{" "}
            {review && (
              <small className="preview">
                → {pct(review.ranking.find((r) => r.id === x.id).p)}
              </small>
            )}
            <progress value={x.p} max="1" />
          </div>
        ))}
        <h3>Contact comparison · network ms · {h.id}</h3>
        <Track h={h} />
        <select
          value={h.id}
          aria-label="Compare disk"
          onChange={(e) => pick(e.target.value)}
        >
          {s.posterior.map((x) => (
            <option key={x.id}>{x.id}</option>
          ))}
        </select>
        <table>
          <thead>
            <tr>
              <th>Site</th>
              <th>Corrected</th>
              <th>Predicted</th>
              <th>Factor</th>
            </tr>
          </thead>
          <tbody>
            {s.sites.map((site) => {
              const f = h.factors.find((x) => x.station === site);
              return (
                <tr key={site}>
                  <td>{site}</td>
                  <td>
                    {Array.isArray(f?.corrected)
                      ? f.corrected.join(" … ")
                      : f?.corrected || "Pending"}
                  </td>
                  <td>{f ? interval(f.prediction) : "—"}</td>
                  <td>{f?.likelihood.toPrecision(4)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!s.sites.length && <p>No deployment yet.</p>}
        {h.factors.map((f) => {
          const avg =
            s.posterior.reduce(
              (n, x) =>
                n +
                Math.exp(
                  x.factors.find((a) => a.station === f.station).logFactor,
                ) *
                  x.weight,
              0,
            ) / s.posterior.reduce((n, x) => n + x.weight, 0);
          return (
            <div key={f.station}>
              {f.station} ·{" "}
              {Math.abs(f.likelihood - avg) < 1e-12
                ? "neutral"
                : f.likelihood > avg
                  ? "favours"
                  : "weakens"}{" "}
              {h.id} against the prior mixture alone
            </div>
          );
        })}
      </section>
      <section className="col-lg-4">
        <h2>Decision history</h2>
        <button onClick={() => window.print()}>Print</button>{" "}
        {events.length === s.version && (
          <a download={id + "-v" + s.version + ".json"} href={download}>
            Export evidence
          </a>
        )}
        <p>
          <a href={"#/evidence?campaign=" + id + "&at=0"}>v0 · Opening</a>
        </p>
        {events.map((e) => (
          <details key={e.version}>
            <summary>
              v{e.version} · {e.actor} / {e.command.action} {e.command.station}{" "}
              {e.command.kind}
            </summary>
            <a href={"#/evidence?campaign=" + id + "&at=" + e.version}>
              Open v{e.version}
            </a>
            <p>
              {e.at} · {e.request}
            </p>
            <code>{JSON.stringify(e.command)}</code>
          </details>
        ))}
      </section>
    </div>
  );
}
function Desk({ role, logout, id, at }) {
  const navigate = useNavigate(),
    [name, type] = useState(id),
    [msg, tell] = useState(""),
    { night, error, refresh } = useNight(id, at);
  const key = "pending:" + role + ":" + id,
    [pending, hold] = useState(() =>
      JSON.parse(sessionStorage.getItem(key) || "null"),
    ),
    [busy, wait] = useState(false);
  async function run(fn) {
    try {
      tell("");
      await fn();
    } catch (e) {
      tell(e.message);
    }
  }
  async function send(c) {
    if (busy || at) return;
    wait(true);
    hold(c);
    sessionStorage.setItem(key, JSON.stringify(c));
    tell("Sending…");
    try {
      const r = await api("api/night/" + id, c);
      tell("Accepted v" + r.version + " · " + c.key);
      hold(null);
      sessionStorage.removeItem(key);
      if (c.action === "report")
        sessionStorage.removeItem("draft:" + role + ":" + id);
      refresh();
    } catch (e) {
      if (e.status >= 400 && e.status < 500 && e.status !== 401) {
        hold(null);
        sessionStorage.removeItem(key);
        tell("Rejected · " + e.message);
        refresh();
      } else tell("Response missing. Retry the same command.");
    } finally {
      wait(false);
    }
  }
  const command = (body) =>
    pending
      ? tell("Retry the pending command first.")
      : send({ ...body, key: crypto.randomUUID(), version: night.version });
  const qs = "?campaign=" + id + (at ? "&" + at.slice(1) : "");
  const world = useMemo(
    () =>
      night && {
        ...night.world,
        model: night.model,
        stations: night.world.stations.map((s) => ({
          ...s,
          p: s.q,
          predictions: night.world.hypotheses.map((h) => {
            const l = Math.sqrt(h.radius ** 2 - (h.centre - s.y) ** 2);
            return l > 0
              ? {
                  start: Math.round((1000 * (s.x - l)) / night.world.speed),
                  end: Math.round((1000 * (s.x + l)) / night.world.speed),
                }
              : null;
          }),
        })),
      },
    [night],
  );
  return (
    <main className="container py-3">
      <header>
        <b>
          ◒ UMBRA <small>/ {role}</small>
        </b>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            navigate("/?campaign=" + name);
          }}
        >
          <input
            aria-label="Campaign"
            pattern="[a-z0-9\-]{1,40}"
            required
            value={name}
            onChange={(e) => type(e.target.value)}
          />
          <button>Open</button>
        </form>
        <button onClick={logout}>Sign out</button>
      </header>
      <nav>
        {[
          ["/", "Plan"],
          ["/capture", "Observe"],
          ["/evidence", "Reconstruct"],
        ].map(([path, label]) => (
          <NavLink key={path} to={path + qs}>
            {label}
          </NavLink>
        ))}
      </nav>
      <div className="strip">
        {id} · {at ? "Historical" : "Current"} · {night?.phase} v
        {night?.version} · {night?.sites.join(", ") || "No saved sites"}{" "}
        {at && <a href={"#/evidence?campaign=" + id}>Return to live</a>}
      </div>
      <div role="status">{msg}</div>
      {error && (
        <p role="alert">
          {error} <button onClick={refresh}>Refresh</button>
        </p>
      )}
      {!at && pending && (
        <div className="panel">
          Pending · {JSON.stringify(pending)}
          <button disabled={busy} onClick={() => send(pending)}>
            Retry safely
          </button>
        </div>
      )}
      {night ? (
        <Night.Provider
          value={{
            role: at ? "analyst" : role,
            world,
            night,
            command,
            id,
            run,
          }}
        >
          <Routes>
            <Route path="/" element={<Planner />} />
            <Route
              path="/capture"
              element={
                <Capture key={night.reports.length + ":" + night.version} />
              }
            />
            <Route path="/evidence" element={<Evidence />} />
          </Routes>
        </Night.Provider>
      ) : (
        !error && "Loading campaign…"
      )}
    </main>
  );
}
function App() {
  const [role, enter] = useState(sessionStorage.role),
    [expired, flag] = useState(false),
    q = new URLSearchParams(useLocation().search),
    id = /^[a-z0-9-]{1,40}$/.test(q.get("campaign") || "")
      ? q.get("campaign")
      : "eclipse",
    at = q.has("at") ? "?at=" + encodeURIComponent(q.get("at")) : "";
  useEffect(() => {
    const expire = () => {
      flag(true);
      enter("");
      sessionStorage.removeItem("token");
      sessionStorage.removeItem("role");
      store.dispatch(selection.actions.set([]));
    };
    window.addEventListener("expired", expire);
    return () => window.removeEventListener("expired", expire);
  }, []);
  useEffect(() => {
    store.dispatch(selection.actions.set([]));
  }, [id, at]);
  return role ? (
    <Desk
      key={id + at}
      {...{ role, id, at }}
      logout={() => {
        sessionStorage.clear();
        store.dispatch(selection.actions.set([]));
        enter("");
        flag(false);
      }}
    />
  ) : (
    <>
      {expired && <p role="alert">Session expired. Sign in to resume.</p>}
      <Login enter={enter} />
    </>
  );
}
createRoot(document.getElementById("root")).render(
  <Provider store={store}>
    <HashRouter>
      <App />
    </HashRouter>
  </Provider>,
);
