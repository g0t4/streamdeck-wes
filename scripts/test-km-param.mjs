#!/usr/bin/env node
// Test harness for KeyboardMaestroHelper.executeMacro's parameter quoting.
//
// Strategy: we can't (and don't want to) actually fire KM macros from a test,
// so we test the same construction the production code uses:
//   1. Build the AppleScript string literal the same way km/client.ts does
//      (JSON.stringify for the value).
//   2. Wrap it as `return <literal>` and run `osascript -e <script>` via
//      execFile (no shell) -- exactly how production invokes it.
//   3. Assert osascript echoes the parameter back byte-for-byte.
//
// Also runs the OLD (broken) construction through a shell for comparison, to
// document which inputs used to blow up.
//
// Usage: node scripts/test-km-param.mjs

import { execFile } from "child_process";
import { exec } from "child_process";
import { promisify } from "util";

const execFileAsync = promisify(execFile);
const execAsync = promisify(exec);

// --- the transform under test (must mirror src/km/client.ts) ---
function buildScriptNew(parameter) {
    let script = `tell application "Keyboard Maestro Engine" to do script ${JSON.stringify("MACRO_UUID")}`;
    if (parameter) {
        script += ` with parameter ${JSON.stringify(parameter)}`;
    }
    return script;
}

// --- the old broken transform, for comparison ---
function buildScriptOld(parameter) {
    let script = `tell application "Keyboard Maestro Engine" to do script "MACRO_UUID"`;
    if (parameter) {
        const escaped = parameter.replace(/"/g, '\\"');
        script += ` with parameter "${escaped}"`;
    }
    return script;
}

// --- harness: same literal, but `return` it instead of telling KM ---
function harnessNew(parameter) {
    return `return ${JSON.stringify(parameter ?? "")}`;
}
function harnessOld(parameter) {
    const escaped = (parameter ?? "").replace(/"/g, '\\"');
    return `return "${escaped}"`;
}

const CASES = [
    ["plain dmx call", "StreamDeckDmxOff()"],
    ["empty", ""],
    ["spaces", "a b"],
    ["single quote", "it's here"],
    ["double quotes", 'say "hi"'],
    ["mixed quote hell", 'mix\'"of\\both'],
    ["backslash only", "C:\\path"],
    ["dollar paren", "$(whoami)"],
    ["backticks", "back`tick`"],
    ["semicolon", "semi;colon"],
    ["tab char", "tab\there"],
    ["newline char", "nl\nhere"],
    ["unicode", "héllo 🎛️"],
];

async function runNew(parameter) {
    // execFile, no shell -- exactly like production
    const { stdout } = await execFileAsync("osascript", ["-e", harnessNew(parameter)]);
    return stdout.replace(/\n$/, "");
}

async function runOld(parameter) {
    // old code: shell string, hand-rolled single-quote escaping
    const script = harnessOld(parameter);
    const shell = `osascript -e '${script.replace(/'/g, "'\\''")}'`;
    try {
        const { stdout } = await execAsync(shell);
        return { ok: true, value: stdout.replace(/\n$/, "") };
    } catch (e) {
        return { ok: false, error: (e.stderr || e.message).split("\n")[0] };
    }
}

let failures = 0;
for (const [label, param] of CASES) {
    const oldRes = await runOld(param);
    let newRes;
    try {
        newRes = await runNew(param);
    } catch (e) {
        newRes = `THREW: ${e.message}`;
    }
    const pass = newRes === (param ?? "");
    if (!pass) failures++;
    const mark = pass ? "PASS" : "FAIL";
    const oldMark = oldRes.ok
        ? (oldRes.value === (param ?? "") ? "old:ok" : "old:WRONG")
        : "old:BROKE";
    console.log(
        `[${mark}] ${label.padEnd(20)} ${JSON.stringify(param).padEnd(24)} (${oldMark})` +
        (pass ? "" : ` got=${JSON.stringify(newRes)}`) +
        (!oldRes.ok ? ` ${oldRes.error}` : "")
    );
}

console.log(failures === 0
    ? `\nAll ${CASES.length} cases passed.`
    : `\n${failures}/${CASES.length} cases FAILED.`);
process.exit(failures === 0 ? 0 : 1);
