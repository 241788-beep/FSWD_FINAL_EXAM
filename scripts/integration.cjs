const { login, request } = require("./rehearsal.cjs"),
  assert = require("node:assert/strict");
(async () => {
  const d = await login("director"),
    a = await login("analyst"),
    id = "race-" + Date.now(),
    path = "api/night/" + id,
    base = process.env.BASE_URL || "http://127.0.0.1:3000",
    other = process.env.SECOND_URL || base;
  const cmd = {
    key: "one",
    version: 0,
    action: "plan",
    sites: ["Gul", "Dadu"],
  };
  async function post(c, token = d, url = base) {
    const r = await fetch(url + "/" + path, {
      method: "POST",
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(c),
    });
    return {
      status: r.status,
      node: r.headers.get("x-node"),
      data: await r.json(),
    };
  }
  for (const [body, t, code] of [
    [cmd, a, 403],
    [cmd, "invalid", 401],
    [{ ...cmd, xyz: 1 }, d, 400],
    [{ ...cmd, end: 1 }, d, 400],
  ])
    assert.equal((await post(body, t)).status, code);
  const pair = await Promise.all([
    post(cmd),
    post({ ...cmd, key: "two" }, d, other),
  ]);
  assert.deepEqual(pair.map((x) => x.status).sort(), [201, 409]);
  console.log(
    "Race",
    pair.map((x) => [x.node, x.status]),
  );
  const key = pair[0].status === 201 ? "one" : "two";
  for (const url of [base, other]) {
    const start = performance.now(),
      r = await fetch(url + "/" + path, {
        headers: { Authorization: "Bearer " + d },
      });
    assert.equal((await r.json()).version, 1);
    console.log("read", r.headers.get("x-node"), performance.now() - start);
  }
  assert.equal(
    (await post({ action: "lock", version: 1, key: "lock" })).status,
    201,
  );
  assert.equal((await request(path, d)).version, 2);
  assert.deepEqual(
    (await post({ ...cmd, key, sites: ["Dadu", "Gul"] })).data,
    pair.find((x) => x.status === 201).data,
  );
  assert.equal((await post({ ...cmd, key, sites: ["Dadu"] })).status, 409);
  for (const url of [base, other]) {
    const r = await fetch(url + "/" + path + "?at=1", {
      headers: { Authorization: "Bearer " + a },
    });
    assert.equal((await r.json()).phase, "Draft");
  }
  assert.equal((await request(path + "/events", a)).length, 2);
  console.log(
    "PASS authentication, authorization, payload, replay, history and key conflict",
  );
  if (process.env.DATABASE_URL) {
    const { Client } = require("pg"),
      one = new Client(process.env.DATABASE_URL),
      two = new Client(process.env.DATABASE_URL);
    await one.connect();
    await two.connect();
    try {
      await one.query("BEGIN");
      await one.query("select pg_advisory_xact_lock(hashtext('bounded'))");
      await two.query("set lock_timeout='200ms'");
      await two.query("select pg_advisory_xact_lock(hashtext('unrelated'))");
      await assert.rejects(
        two.query("select pg_advisory_xact_lock(hashtext('bounded'))"),
        { code: "55P03" },
      );
      console.log("PASS unrelated lock and bounded contention");
      await one.query(
        "CREATE TEMP TABLE history AS SELECT 'c'||(i/100)::text campaign, i%100 version, repeat('x',250) snapshot FROM generate_series(1,100000) i; CREATE UNIQUE INDEX history_cv ON history(campaign,version); ANALYZE history",
      );
      console.log(
        (
          await one.query(
            "EXPLAIN (ANALYZE,BUFFERS) SELECT snapshot FROM history WHERE campaign='c456' AND version=14",
          )
        ).rows
          .map((r) => r["QUERY PLAN"])
          .join("\n"),
      );
    } finally {
      await one.end();
      await two.end();
    }
  }
})();
