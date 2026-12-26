import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { acceptedLicenses, assemble, asText, copyrightLines, htmlText, isAccepted, missingText } from "./third-party-licenses.mjs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const entry = (values) => ({ name: "a", version: "1", license: "MIT", authors: [], source: "", texts: ["text"], ...values });

test("about.toml and deny.toml approve the same licenses", () => {
  const about = acceptedLicenses(read("about.toml"), "accepted");
  assert.deepEqual(about.toSorted(), acceptedLicenses(read("deny.toml"), "allow").toSorted());
  assert.ok(about.includes("MIT"));
});

test("a license expression needs one approved way to fulfil it", () => {
  const accepted = ["MIT", "Apache-2.0", "Apache-2.0 WITH LLVM-exception"];
  for (const good of ["MIT", "GPL-3.0-only OR MIT", "(MIT OR GPL-2.0-only) AND Apache-2.0", "Apache-2.0 WITH LLVM-exception"]) {
    assert.equal(isAccepted(good, accepted), true, good);
  }
  for (const bad of ["", "GPL-3.0-only", "LGPL-2.1-or-later", "MIT AND LGPL-2.1-only", "SEE LICENSE IN x", "MIT OR", "(MIT", "MIT/Apache-2.0"]) {
    assert.equal(isAccepted(bad, accepted), false, bad);
  }
});

test("an unapproved license or a missing text stops the build and names the library", () => {
  assert.throws(() => assemble([entry({ name: "bad", license: "GPL-3.0-only" })], ["MIT"]), /bad 1: license "GPL-3.0-only"/);
  assert.throws(() => assemble([entry({ name: "empty", texts: [] })], ["MIT"]), /empty 1: no license text/);
});

test("equal license texts are stored once, authors replace a missing copyright", () => {
  const list = assemble([entry({ name: "b", authors: ["Jo <jo@example.com>"] }), entry({})], ["MIT"]);
  assert.deepEqual(list.libraries.map((l) => [l.name, l.texts, l.copyright]), [["a", [0], []], ["b", [0], ["Jo"]]]);
  assert.match(asText(list), /b 1\nLicense: MIT\nJo\n/);
});

test("copyright lines are found, templates and license wording are not", () => {
  const text = [
    "  Copyright (c) 2020 Jo",
    "// Copyright 2021 Al",
    "Copyright (c) Meta Platforms, Inc.",
    "Copyright [yyyy] [name of copyright owner]",
    "copyright notice that is included in or attached to the work",
    "The above copyright notice and this permission notice",
  ].join("\n");
  assert.deepEqual(copyrightLines([text, text]), ["Copyright (c) 2020 Jo", "Copyright 2021 Al", "Copyright (c) Meta Platforms, Inc."]);
});

test("replacement texts are matched by name or prefix", () => {
  const texts = { "x.txt": ["objc2", "objc2-*"] };
  assert.equal(missingText("objc2-app-kit", texts), "x.txt");
  assert.equal(missingText("objc2x", texts), null);
});

test("HTML becomes plain text", () => {
  assert.equal(htmlText("<head><title>T</title></head><p>A &#60;b&#62; &amp; c</p>"), "A <b> & c");
  assert.equal(htmlText("<p>A</p><<b>script>B <c"), "Ascript>B c");
});
