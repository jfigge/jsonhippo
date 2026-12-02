/*
 * Copyright 2026 Jason Figge
 *
 * This file is part of JsonHippo.
 *
 * JsonHippo is free software: you can redistribute it and/or modify it under
 * the terms of the GNU General Public License as published by the Free
 * Software Foundation, either version 3 of the License, or (at your option)
 * any later version.
 *
 * JsonHippo is distributed in the hope that it will be useful, but WITHOUT
 * ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or
 * FITNESS FOR A PARTICULAR PURPOSE. See the GNU General Public License for
 * more details.
 *
 * You should have received a copy of the GNU General Public License along
 * with JsonHippo. If not, see <https://www.gnu.org/licenses/>.
 */

// Bringing a change on disk and unsaved changes together (disk/merge-text.js
// and disk/structural-merge.js).

import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { mergeText } from "../src/js/disk/merge-text.js";
import { parse } from "../src/js/parser/parser.js";
import { shape } from "./helpers.js";

const BASE = `{
  "port": 8080,
  "host": "a",
  "tags": [
    "x",
    "y"
  ],
  "db": {
    "user": "sam",
    "pool": 5
  }
}
`;
const edit = (text, ...pairs) => pairs.reduce((t, [from, to]) => {
  assert.ok(t.includes(from), from);
  return t.replace(from, to);
}, text);
const merge = (mine, disk, base = BASE) => mergeText(base, mine, disk);
const conflicts = (mine, disk, base = BASE) => {
  const merged = merge(mine, disk, base);
  assert.equal(merged.ok, false, merged.text);
  return merged.conflicts;
};

describe("changes that do not clash", () => {
  test("neighbouring members, each changed on one side, keep the text as written", () => {
    const merged = merge(edit(BASE, ['"a"', '"B"']), edit(BASE, ["8080", "9090"]));
    assert.deepEqual(merged, { ok: true, text: edit(BASE, ['"a"', '"B"'], ["8080", "9090"]) });
  });

  test("a member added here, another removed on disk", () => {
    const merged = merge(edit(BASE, ['"a",', '"a",\n  "new": true,']), edit(BASE, ['    "user": "sam",\n', ""]));
    assert.ok(merged.ok);
    assert.deepEqual(shape(parse(merged.text).ast), shape(parse(edit(BASE, ['"a",', '"a",\n  "new": true,'], ['    "user": "sam",\n', ""])).ast));
  });

  test("the same change on both sides", () => {
    const both = edit(BASE, ["8080", "1"]);
    assert.equal(merge(both, both).text, both);
  });

  test("different fields of one record in an array", () => {
    const base = '[\n  {\n    "id": 1,\n    "a": 1,\n    "b": 1\n  }\n]\n';
    const merged = merge(edit(base, ['"a": 1', '"a": 2']), edit(base, ['"b": 1', '"b": 2']), base);
    assert.equal(merged.text, edit(base, ['"a": 1', '"a": 2'], ['"b": 1', '"b": 2']));
  });

  test("order in an array is kept: disk's new element goes where disk put it", () => {
    const merged = merge(edit(BASE, ["8080", "1"]), edit(BASE, ['"x",', '"w",\n    "x",']));
    assert.deepEqual(shape(parse(merged.text).ast).object[2][1].array, [{ string: "w" }, { string: "x" }, { string: "y" }]);
  });
});

describe("changes that clash", () => {
  test("the same value, named by its path and line", () => {
    assert.deepEqual(conflicts(edit(BASE, ["8080", "1"]), edit(BASE, ["8080", "2"])), [
      { path: "$.port", lines: [2, 2], message: "changed both here and on disk" },
    ]);
  });

  test("changed here and removed on disk, and the other way about", () => {
    const changed = edit(BASE, ['"sam"', '"jo"']);
    const removed = edit(BASE, ['    "user": "sam",\n', ""]);
    assert.equal(conflicts(changed, removed)[0].message, "changed here, removed on disk");
    assert.equal(conflicts(removed, changed)[0].message, "removed here, changed on disk");
  });

  test("the same key added on both sides, on different lines: no line clashes", () => {
    const mine = edit(BASE, ["{\n", '{\n  "new": 1,\n']);
    const disk = edit(BASE, ['  "db"', '  "new": 2,\n  "db"']);
    assert.deepEqual(conflicts(mine, disk).map((c) => c.path), ["$.new"]);
  });

  test("the same key and value added on different lines would be there twice", () => {
    const mine = edit(BASE, ["{\n", '{\n  "new": 1,\n']);
    const disk = edit(BASE, ['  "db"', '  "new": 1,\n  "db"']);
    assert.match(conflicts(mine, disk)[0].message, /same part of the text/);
  });

  test("both append to an array", () => {
    const mine = edit(BASE, ['"y"', '"y",\n    "m"']);
    const disk = edit(BASE, ['"y"', '"y",\n    "d"']);
    assert.deepEqual(conflicts(mine, disk)[0].path, "$.tags");
  });

  test("minified: everything is one line", () => {
    const base = '{"a":1,"b":1}';
    assert.equal(merge('{"a":2,"b":1}', '{"a":1,"b":2}', base).ok, false);
  });

  test("a key there twice makes its object one value", () => {
    const base = '{\n  "o": {\n    "k": 1,\n    "k": 2,\n    "z": 1\n  },\n  "q": 1\n}\n';
    assert.equal(conflicts(edit(base, ['"k": 1', '"k": 3']), edit(base, ['"z": 1', '"z": 2']), base)[0].path, "$.o");
    // and apart from it, merging goes on
    assert.ok(merge(edit(base, ['"k": 1', '"k": 3']), edit(base, ['"q": 1', '"q": 2']), base).ok);
  });

  test("the order of duplicate keys matters, though the members are the same", () => {
    const base = '{\n  "k": 1,\n  "k": 2,\n  "z": 1\n}\n';
    const mine = '{\n  "k": 2,\n  "k": 1,\n  "z": 1\n}\n';
    assert.equal(merge(mine, edit(base, ['"z": 1', '"z": 2']), base).ok, false);
  });

  test("numbers are compared as written", () => {
    const base = '{\n  "n": 1,\n  "m": 1\n}\n';
    assert.equal(merge(edit(base, ['"n": 1', '"n": 1.0']), edit(base, ['"n": 1', '"n": 1e0']), base).ok, false);
  });
});

describe("text that is not JSON", () => {
  test("on disk: a half-written file is never merged", () => {
    assert.match(conflicts(edit(BASE, ["8080", "1"]), BASE.slice(0, 40))[0].message, /on disk is not valid JSON. Line \d+, col \d+/);
  });

  test("here: the line is named", () => {
    const [c] = conflicts(edit(BASE, ["8080", "oops"]), edit(BASE, ['"a"', '"b"']));
    assert.match(c.message, /^your version is not valid JSON/);
    assert.deepEqual(c.lines, [2, 2]);
  });

  test("an unsaved change only here, or only on disk, needs no merge", () => {
    assert.equal(merge("{ broken", BASE).text, "{ broken");
    assert.equal(merge(BASE, "{ broken").text, "{ broken");
  });

  test("nested too deeply: a conflict, not a crash", () => {
    const deep = (n, x) => `${"[\n".repeat(n)}${x}${"\n]".repeat(n)}\n`;
    assert.match(conflicts(`${deep(2000, 2)}`, `\n${deep(2000, 1)} `, deep(2000, 1))[0].message, /too deeply/);
  });
});

test("a merge that is offered always parses, and one side's changes are all there", () => {
  let seed = 7;
  const pick = (n) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor((seed / 4294967296) * n);
  };
  const write = (o) => `{\n${Object.entries(o).map(([k, v]) => `  "${k}": ${v}`).join(",\n")}\n}\n`;
  let merged = 0;
  for (let k = 0; k < 3000; k++) {
    const base = {};
    for (let i = 0; i < 6; i++) base[`k${i}`] = pick(3);
    const change = () => {
      const o = { ...base };
      for (let i = 0; i < 2; i++) {
        const key = `k${pick(8)}`;
        if (pick(3) === 0) delete o[key];
        else o[key] = pick(9);
      }
      return o;
    };
    const mine = change();
    const disk = change();
    const result = mergeText(write(base), write(mine), write(disk));
    if (!result.ok) continue;
    merged++;
    const expected = {};
    for (const key of new Set([...Object.keys(mine), ...Object.keys(disk)])) {
      const v = base[key] === mine[key] ? disk[key] : mine[key];
      if (v !== undefined) expected[key] = v;
    }
    assert.deepEqual(JSON.parse(result.text), expected);
  }
  assert.ok(merged > 300, `${merged} merged`);
});
