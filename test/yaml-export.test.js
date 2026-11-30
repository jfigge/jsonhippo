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

import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { parse } from "../src/js/parser/parser.js";
import { toYaml, plainSafe } from "../src/js/yaml-export.js";
import { makeDeep } from "./fixtures/generate.js";

const yaml = (text, options) => toYaml(parse(text).ast, options).text;

describe("layout", () => {
  test("mappings and sequences in block style, lists indented under their key", () => {
    assert.equal(yaml('{"a":[1,{"b":"yes","c":2}],"d":"x"}'), "a:\n  - 1\n  - b: \"yes\"\n    c: 2\nd: x\n");
  });

  test("indent 4 nests by 4, a collection in a sequence still starts after the dash", () => {
    assert.equal(yaml('{"a":{"b":[{"c":1,"d":2}]}}', { indent: 4 }), "a:\n    b:\n        - c: 1\n          d: 2\n");
  });

  test("nested sequences start on the dash's line", () => {
    assert.equal(yaml("[[1,2],[]]"), "- - 1\n  - 2\n- []\n");
  });

  test("empty collections stay flow", () => {
    assert.equal(yaml('{"a":{},"b":[]}'), "a: {}\nb: []\n");
    assert.equal(yaml("{}"), "{}\n");
    assert.equal(yaml("[]"), "[]\n");
  });

  test("a root scalar is written on its own", () => {
    assert.equal(yaml('"hello"'), "hello\n");
    assert.equal(yaml("42"), "42\n");
    assert.equal(yaml("null"), "null\n");
  });

  test("a key YAML 1.1 reads as a boolean is quoted", () => {
    assert.equal(yaml('{"n":1,"on":2}'), '"n": 1\n"on": 2\n');
  });

  test("numbers keep every digit, booleans and null are plain", () => {
    assert.equal(yaml('{"big":12345678901234567890,"f":1.50,"e":-2E+3,"t":true,"z":null}'), "big: 12345678901234567890\nf: 1.50\ne: -2E+3\nt: true\nz: null\n");
  });

  test("a key over 1024 characters is written as an explicit key", () => {
    const key = "k".repeat(1100);
    assert.equal(yaml(`{"${key}":1}`), `? "${key}"\n: 1\n`);
  });
});

describe("quoting", () => {
  for (const s of ["true", "False", "yes", "NO", "on", "y", "null", "~", "1.0", "42", "-1", "+1", ".5", "0x1F", "0o17", "1_000", "1:30", "2026-10-18", ".inf", "-.Inf", ".NaN", "", " x", "x ", "a: b", "a #b", "end:", "#x", "-x", "- x", "?x", "*x", "&x", "!x", "|", ">", "'x", '"x', "%x", "@x", "`x", "[x", "{x", "---", "...", "a\nb", "tab\there", "\u0085", "<<", "="]) {
    test(`${JSON.stringify(s)} is quoted`, () => {
      assert.equal(plainSafe(s), false);
    });
  }

  for (const s of ["x", "hello world", "name", "a:b", "a#b", "http://example.com/x?y=1", "x-y", "über", "a, b", "x [y]", "it's", 'say "hi"']) {
    test(`${JSON.stringify(s)} is plain`, () => {
      assert.equal(plainSafe(s), true);
    });
  }

  test("keys are also quoted for flow indicators and colons", () => {
    assert.equal(plainSafe("a,b", true), false);
    assert.equal(plainSafe("a:b", true), false);
    assert.equal(yaml('{"a:b":1,"x":"a:b"}'), '"a:b": 1\nx: a:b\n');
  });

  test("quoted strings escape what YAML needs escaped", () => {
    assert.equal(yaml('["a\\nb","\\"q","\\u007f","\\u2028"]'), '- "a\\nb"\n- "\\"q"\n- "\\u007f"\n- "\\u2028"\n');
  });
});

describe("duplicates", () => {
  test("duplicate keys are kept and counted, per object", () => {
    const { text, duplicates } = toYaml(parse('{"a":1,"a":2,"b":{"c":1,"c":2,"c":3}}').ast);
    assert.equal(text, "a: 1\na: 2\nb:\n  c: 1\n  c: 2\n  c: 3\n");
    assert.equal(duplicates, 3);
  });

  test("no duplicates, none counted", () => {
    assert.equal(toYaml(parse('{"a":{"a":1}}').ast).duplicates, 0);
  });
});

describe("depth", () => {
  test("10,000 levels deep writes without overflowing the call stack", () => {
    const { ast } = parse(makeDeep(10000));
    assert.equal(yaml(makeDeep(10000)), `${"- ".repeat(9999)}[]\n`);
    assert.equal(toYaml(ast).duplicates, 0);
  });
});
