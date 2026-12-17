import assert from "node:assert/strict";
import test from "node:test";
import { flagsFromDumpHelp, mysqlDumpPrivilegeFlags, resetMysqlDumpFlags } from "../src/lib/mysql-dump-flags.js";

const MYSQL_26_HELP = `  -y, --no-tablespaces
                      Do not dump any tablespace information.
  --add-drop-masking-policy
                      Add a DROP MASKING POLICY before each create.
                      (Defaults to on; use --skip-add-drop-masking-policy to disable.)
  --column-statistics Add an ANALYZE TABLE statement to regenerate any existing
                      column statistics.
  --masking-policies  Dump masking policies as logical definitions in the form
                      of CREATE MASKING POLICY
                      (Defaults to on; use --skip-masking-policies to disable.)
`;

test("masking policy help yields the skip flag", () => {
    assert.deepEqual(
        flagsFromDumpHelp("  --masking-policies  Dump masking policies as logical definitions"),
        ["--skip-masking-policies"],
    );
});

test("real mysql 26 help yields the skip flag for the option it actually has", () => {
    assert.deepEqual(flagsFromDumpHelp(MYSQL_26_HELP), [
        "--skip-masking-policies",
        "--column-statistics=0",
        "--no-tablespaces",
    ]);
});

test("add-drop-masking-policy and skip hints alone do not trigger the skip flag", () => {
    assert.deepEqual(
        flagsFromDumpHelp("  --add-drop-masking-policy\n  (use --skip-add-drop-masking-policy to disable.)"),
        [],
    );
});

test("mysql 8 help skips column statistics and tablespaces", () => {
    assert.deepEqual(
        flagsFromDumpHelp("  --column-statistics\n  --no-tablespaces"),
        ["--column-statistics=0", "--no-tablespaces"],
    );
});

test("old dump help yields no privilege flags", () => {
    assert.deepEqual(flagsFromDumpHelp("  --single-transaction\n  --set-gtid-purged"), []);
});

test("empty help yields no privilege flags", () => {
    assert.deepEqual(flagsFromDumpHelp(""), []);
    assert.deepEqual(flagsFromDumpHelp(null), []);
});

test("privilege flags are read from dump help and cached", async () => {
    resetMysqlDumpFlags();
    const calls = [];
    globalThis.muxy = {
        async exec(argv) {
            calls.push(argv);
            return {
                exitCode: 0,
                stdout: "  --masking-policies\n  --column-statistics\n  --no-tablespaces\n",
                stderr: "",
            };
        },
    };
    const first = await mysqlDumpPrivilegeFlags("mysqldump");
    const second = await mysqlDumpPrivilegeFlags("mysqldump");
    assert.deepEqual(first, [
        "--skip-masking-policies",
        "--column-statistics=0",
        "--no-tablespaces",
    ]);
    assert.deepEqual(second, first);
    assert.equal(calls.length, 1);
    assert.deepEqual(calls[0], ["mysqldump", "--help"]);
});

test("missing dump help yields no privilege flags", async () => {
    resetMysqlDumpFlags();
    globalThis.muxy = {
        async exec() {
            return { exitCode: 1, stdout: "", stderr: "unknown option" };
        },
    };
    assert.deepEqual(await mysqlDumpPrivilegeFlags("mysqldump"), []);
});
