const { chromium } = require("playwright-core");
const assert = require("node:assert/strict");
(async () => {
  const b = await chromium.launch({
    executablePath: process.env.CHROME || "/usr/bin/chromium",
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });
  try {
    const id = "ui-" + Date.now(),
      base = process.env.BASE_URL || "http://127.0.0.1:3000";
    async function page(role, path, width) {
      const p = await b.newPage({ viewport: { width, height: 900 } });
      p.setDefaultTimeout(10000);
      p.on("pageerror", (e) => console.error(e.message));
      await p.goto(base + "/#/" + path + "?campaign=" + id);
      await p.locator("select").first().selectOption(role);
      await p
        .locator("input[type=password]")
        .fill(process.env[role.toUpperCase() + "_PASSWORD"] || role + "-local");
      await p.getByText("Sign in").click();
      await p.locator(".strip").waitFor();
      return p;
    }
    const [d, o, a] = await Promise.all([
      page("director", "", 1366),
      page("observer", "capture", 390),
      page("analyst", "evidence", 1366),
    ]);
    await d.getByText("Optimise", { exact: true }).click();
    await d.getByLabel("Select Chitral").check();
    await d.getByLabel("Exclude Dadu").check();
    await d.getByText("Compare at 14 credits").click();
    await d.getByText(/excluded Dadu/).waitFor();
    await d.getByText("Use saved").click();
    await d.getByLabel("Select Bannu").check();
    await d.getByText("Save plan").click();
    await d.getByText("Lock saved plan").click();
    await d.locator(".strip").filter({ hasText: "Live v2" }).waitFor();
    console.log("PASS director saved and locked one site");
    await o.getByLabel("Signal").selectOption("HIT");
    await o.locator("[name=start]").fill("-100");
    await o.reload();
    await o.locator("[name=end]").fill("110");
    assert.equal(await o.locator("[name=start]").inputValue(), "-100");
    await o.getByText("Submit revision 1").click();
    await o.getByText(/Accepted v3/).waitFor();
    assert(await o.evaluate(() => document.documentElement.scrollWidth <= 390));
    console.log("PASS observer polling, reload and signed contacts at 390px");
    await a.locator(".strip").filter({ hasText: "Live v3" }).waitFor();
    await a.getByText(/v2 · director/).click();
    await a.getByText("Open v2").click();
    await a.locator(".strip").filter({ hasText: "Historical" }).waitFor();
    await d.getByText("Observe", { exact: true }).click();
    await d.getByText("Seal campaign").click();
    await d.locator(".strip").filter({ hasText: "Sealed" }).waitFor();
    const event = a.waitForEvent("download");
    await a.getByText("Export evidence").click();
    const file = await (await event).path();
    const replay = JSON.parse(
      require("node:child_process").execFileSync(
        process.execPath,
        ["scripts/replay.cjs", file],
        { encoding: "utf8" },
      ),
    );
    assert.equal(replay.campaign, id);
    assert.equal(replay.version, 2);
    console.log("PASS exported history replays offline at v2");
    await a.waitForTimeout(3200);
    assert.match(await a.locator(".strip").innerText(), /v2/);
    await a.getByText("Return to live").click();
    await a.locator(".strip").filter({ hasText: "Sealed v4" }).waitFor();
    await a.getByLabel("Temporary preview").selectOption("*");
    await a.getByText(/Preview · Inconclusive/).waitFor();
    console.log(
      "PASS analyst history pinned, current publication and cloud preview",
    );
  } finally {
    await b.close();
  }
})();
