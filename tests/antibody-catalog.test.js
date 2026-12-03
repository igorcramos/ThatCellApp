const test = require("node:test");
const assert = require("node:assert/strict");
require("../antibody-catalog.js");

const { lookup } = globalThis.antibodyCatalog;

test("an exact primary includes clone and points to the manufacturer", async () => {
  const result = await lookup({ vendor: " CST ", catalog: "#3547" });
  assert.equal(result.status, "found");
  assert.equal(result.record.catalog, "3547");
  assert.equal(result.record.role, "primary");
  assert.equal(result.record.host, "Rabbit");
  assert.equal(result.record.clone, "C8B1");
  assert.equal(new URL(result.record.sourceUrl).hostname, "www.cellsignal.com");
});

test("verified vendor names and catalog formatting variants are accepted", async () => {
  const { record } = await lookup({ vendor: "Thermo Fisher Scientific", catalog: "a21429" });
  assert.equal(record.catalog, "A-21429");
  assert.equal(record.role, "secondary");
  assert.equal(record.host, "Goat");
  assert.equal(record.target, "Rabbit IgG (H+L)");
  assert.equal(record.conjugate, "Alexa Fluor 555");
  assert.equal(new URL(record.sourceUrl).hostname, "www.thermofisher.com");
});

test("conjugated primary remains primary and source is a separate SKU", async () => {
  const { record } = await lookup({ catalog: "17286" });
  assert.equal(record.role, "primary");
  assert.equal(record.conjugate, "Alexa Fluor 555");
  const unconjugated = await lookup({ catalog: "9367" });
  assert.equal(unconjugated.record.conjugate, "");
});

test("the wrong vendor, suffix, or adjacent product never silently autofills", async () => {
  for (const [vendor, catalog] of [["Abcam", "3547"], ["CST", "9367S"], ["Invitrogen", "A-21428"], ["Invitrogen", "21429"]]) {
    const result = await lookup({ vendor, catalog });
    assert.equal(result.status, "not-found");
    assert.equal(new URL(result.searchUrl).searchParams.get("q"), vendor + " " + catalog);
  }
});

test("invalid queries are safely rejected or encoded in a fixed HTTPS fallback", async () => {
  assert.deepEqual(await lookup({ catalog: null }), { status: "not-found" });
  assert.deepEqual(await lookup({ catalog: "9".repeat(101) }), { status: "not-found" });
  const { searchUrl } = await lookup({ catalog: "missing&redirect=javascript:123" });
  const url = new URL(searchUrl);
  assert.equal(url.origin, "https://scicrunch.org");
  assert.equal(url.searchParams.get("q"), "missing&redirect=javascript:123");
  assert.equal(url.searchParams.has("redirect"), false);
});

test("editing a filled form never mutates the starter catalog", async () => {
  const first = await lookup({ catalog: "ab5076" });
  first.record.host = "Changed by user";
  assert.equal((await lookup({ catalog: "AB5076" })).record.host, "Goat");
});
