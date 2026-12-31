const fs = require("fs"),
  { opening, decide, view } = require("../dist/night"),
  assert = require("node:assert/strict");
const file = JSON.parse(fs.readFileSync(process.argv[2])),
  rows = file.journal || file,
  cut = Number(process.argv[3] ?? rows.length);
if (!Number.isInteger(cut) || cut < 0 || cut > rows.length)
  throw Error("Unknown version");
const base = rows[0]?.snapshot || file.publication || opening();
let s = {
  ...opening(),
  world: base.world,
  model: base.model,
  catalogue: base.catalogue,
  release: base.release,
};
const plain = (x) => JSON.parse(JSON.stringify(x));
for (const e of rows.slice(0, cut)) {
  try {
    assert.equal(e.campaign, file.campaign ?? rows[0].campaign);
    assert.equal(e.key, e.command.key);
    assert.equal(e.version, s.version + 1);
    s = decide(s, e.command, e.actor);
    assert.deepEqual(plain(s), e.snapshot);
    if (e.response) assert.deepEqual(plain(view(s)), e.response);
  } catch (err) {
    throw Error(
      "Divergence at decision " + e.version + " " + err.message.slice(0, 250),
    );
  }
}
const v = view(s);
if (file.publication && cut === rows.length)
  assert.deepEqual(plain(v), file.publication);
console.log(
  JSON.stringify(
    {
      campaign: file.campaign ?? rows[0]?.campaign,
      version: cut,
      phase: s.phase,
      verdict: v.verdict,
      posterior: v.posterior.map(({ id, p }) => ({ id, p })),
    },
    null,
    2,
  ),
);
