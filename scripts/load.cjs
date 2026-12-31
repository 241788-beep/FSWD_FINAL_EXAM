const { login, request } = require("./rehearsal.cjs"),
  fs = require("fs"),
  os = require("os");
(async () => {
  const base = process.env.BASE_URL || "http://127.0.0.1:3000",
    token = await login("director"),
    prefix = "load-" + Date.now(),
    samples = [],
    site = (await request("api/search", token)).sites[0];
  const read = "api/night/" + prefix;
  await request(read, token, {
    key: "seed",
    version: 0,
    action: "plan",
    sites: [site],
  });
  for (let i = 0; i < 100; i++) await request(read, token);
  const start = performance.now();
  let index = 0;
  await Promise.all(
    Array.from({ length: 20 }, async () => {
      while (index < 1000) {
        const i = index++,
          write = i % 8 === 0,
          key = "op-" + i,
          path = read + (write ? "-" + i : ""),
          t = performance.now(),
          r = { i, write, key, path, at: new Date().toISOString() };
        if (i === 250 && process.env.SIGNAL_FILE)
          fs.writeFileSync(process.env.SIGNAL_FILE, "250");
        try {
          const res = await fetch(base + "/" + path, {
            signal: AbortSignal.timeout(5000),
            method: write ? "POST" : "GET",
            headers: {
              Authorization: "Bearer " + token,
              "Content-Type": "application/json",
            },
            body: write
              ? JSON.stringify({
                  key,
                  version: 0,
                  action: "plan",
                  sites: [site],
                })
              : undefined,
          });
          r.node = res.headers.get("x-node");
          r.request = res.headers.get("x-request-id");
          r.status = res.status;
          await res.arrayBuffer();
          r.ok = res.ok;
        } catch (e) {
          r.error = e.name;
        }
        r.ms = performance.now() - t;
        samples.push(r);
      }
    }),
  );
  const seconds = (performance.now() - start) / 1000,
    reads = samples
      .filter((r) => !r.write && r.ok)
      .map((r) => r.ms)
      .sort((a, b) => a - b);
  let recorded = 0;
  for (const r of samples.filter((r) => r.write)) {
    const events = await request(r.path + "/events", token);
    r.recorded = events.some((e) => e.key === r.key);
    if (r.recorded) recorded++;
  }
  const summary = {
    cpu: os.cpus()[0].model,
    cores: os.cpus().length,
    ramGB: os.totalmem() / 1e9,
    seconds,
    rps: 1000 / seconds,
    readP50: reads[Math.ceil(0.5 * reads.length) - 1],
    readP95: reads[Math.ceil(0.95 * reads.length) - 1],
    recorded,
    failed: samples.filter((r) => !r.ok).length,
    replicas: samples.reduce((a, r) => {
      a[r.node] = (a[r.node] || 0) + 1;
      return a;
    }, {}),
  };
  console.log(summary);
  fs.writeFileSync(
    process.env.RESULT || "load.json",
    JSON.stringify({ summary, samples }),
  );
  if (summary.failed >= 10 || recorded !== 125 || summary.readP95 >= 500)
    process.exitCode = 1;
})();
