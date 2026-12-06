"use client";

import { MAX_OUTPUT, RUNS_IN_BROWSER, type CodeLang, type RunResult } from "./code";

/*
 * Runs the student's code for the interview code panel.
 *   Python      Pyodide (CPython compiled to WebAssembly) in a Web Worker, loaded from jsDelivr the first time (~10 MB,
 *               then cached by the browser).
 *   JavaScript  a plain Web Worker.
 *   C, C++, Java  POST /api/code/run (Wandbox, see lib/code-server.ts).
 * Workers keep the page responsive and are killed after a time limit, so an infinite loop cannot hang the interview.
 */

const PYODIDE = "https://cdn.jsdelivr.net/pyodide/v314.0.8/full/";
const RUN_LIMIT_MS = 8000;

const PY_WORKER = `
let py = null;
self.onmessage = async (e) => {
  const { source, stdin } = e.data;
  try {
    if (!py) {
      // Pyodide 314+ refuses classic workers, so this runs as a module worker and imports the ES build.
      const m = await import(${JSON.stringify(PYODIDE)} + "pyodide.mjs");
      py = await m.loadPyodide({ indexURL: ${JSON.stringify(PYODIDE)} });
    }
    const lines = stdin === "" ? [] : stdin.replace(/\\r/g, "").split("\\n");
    let i = 0;
    py.setStdin({ stdin: () => (i < lines.length ? lines[i++] + "\\n" : undefined) });
    const out = [], err = [];
    py.setStdout({ batched: (s) => out.push(s) });
    py.setStderr({ batched: (s) => err.push(s) });
    self.postMessage({ type: "started" });
    const globals = py.globals.get("dict")();
    try {
      await py.runPythonAsync(source, { globals });
      self.postMessage({ type: "done", ok: true, stdout: out.join("\\n"), stderr: err.join("\\n") });
    } catch (ex) {
      const msg = String(ex && ex.message || ex);
      const at = msg.indexOf('File "<exec>"');
      const clean = at >= 0 ? "Traceback (most recent call last):\\n  " + msg.slice(at) : msg;
      self.postMessage({ type: "done", ok: false, stdout: out.join("\\n"), stderr: (err.join("\\n") + "\\n" + clean).trim() });
    } finally {
      globals.destroy();
    }
  } catch (ex) {
    self.postMessage({ type: "failed", message: String(ex && ex.message || ex) });
  }
};`;

const JS_WORKER = `
self.onmessage = async (e) => {
  const { source, stdin } = e.data;
  const lines = stdin === "" ? [] : stdin.replace(/\\r/g, "").split("\\n");
  let i = 0;
  const out = [], err = [];
  const fmt = (a) => a.map((x) => (typeof x === "string" ? x : (() => { try { return JSON.stringify(x); } catch { return String(x); } })())).join(" ");
  const con = { log: (...a) => out.push(fmt(a)), info: (...a) => out.push(fmt(a)), warn: (...a) => err.push(fmt(a)), error: (...a) => err.push(fmt(a)) };
  const input = () => (i < lines.length ? lines[i++] : null);
  self.postMessage({ type: "started" });
  try {
    const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
    await new AsyncFunction("console", "input", "readline", "prompt", source)(con, input, input, input);
    self.postMessage({ type: "done", ok: true, stdout: out.join("\\n"), stderr: err.join("\\n") });
  } catch (ex) {
    self.postMessage({ type: "done", ok: false, stdout: out.join("\\n"), stderr: (err.join("\\n") + "\\n" + String(ex && ex.name ? ex.name + ": " + ex.message : ex)).trim() });
  }
};`;

const workers: Partial<Record<"python" | "javascript", Worker>> = {};
const cap = (s: string) => (s.length > MAX_OUTPUT ? `${s.slice(0, MAX_OUTPUT)}\n… (output cut)` : s);

function workerFor(lang: "python" | "javascript") {
  let w = workers[lang];
  if (!w) {
    const url = URL.createObjectURL(new Blob([lang === "python" ? PY_WORKER : JS_WORKER], { type: "text/javascript" }));
    w = new Worker(url, { type: lang === "python" ? "module" : "classic" });
    workers[lang] = w;
  }
  return w;
}

/** True once Pyodide has been loaded in this tab (the first Python run downloads it). */
export const pythonLoaded = () => !!workers.python && pyReady;
let pyReady = false;

function runInBrowser(lang: "python" | "javascript", source: string, stdin: string, onStatus?: (s: string) => void): Promise<RunResult> {
  const t0 = performance.now();
  return new Promise((resolve) => {
    const w = workerFor(lang);
    let limit: ReturnType<typeof setTimeout> | null = null;
    let loadLimit: ReturnType<typeof setTimeout> | null = null;
    const end = (r: Omit<RunResult, "ms">) => {
      if (limit) clearTimeout(limit);
      if (loadLimit) clearTimeout(loadLimit);
      w.onmessage = null;
      resolve({ ...r, ms: Math.round(performance.now() - t0) });
    };
    const kill = () => {
      w.terminate();
      delete workers[lang];
      if (lang === "python") pyReady = false;
    };
    if (lang === "python" && !pyReady) {
      onStatus?.("Loading Python in your browser (first run only, about 10 MB)…");
      loadLimit = setTimeout(() => {
        kill();
        end({ ok: false, stdout: "", stderr: "", compileError: "", exitCode: null, unavailable: "Python took too long to load on this connection. Try again, or submit your code without running it." });
      }, 90_000);
    }
    w.onmessage = (e: MessageEvent<{ type: string; ok?: boolean; stdout?: string; stderr?: string; message?: string }>) => {
      const m = e.data;
      if (m.type === "started") {
        if (lang === "python") pyReady = true;
        if (loadLimit) clearTimeout(loadLimit);
        onStatus?.("Running…");
        limit = setTimeout(() => {
          kill();
          end({ ok: false, stdout: "", stderr: `Stopped after ${RUN_LIMIT_MS / 1000} seconds: is there an infinite loop, or is it waiting for more input?`, compileError: "", exitCode: null, timedOut: true });
        }, RUN_LIMIT_MS);
      } else if (m.type === "done") {
        end({ ok: !!m.ok, stdout: cap(m.stdout ?? ""), stderr: cap(m.stderr ?? ""), compileError: "", exitCode: m.ok ? 0 : 1 });
      } else if (m.type === "failed") {
        kill();
        end({ ok: false, stdout: "", stderr: "", compileError: "", exitCode: null, unavailable: `Could not start Python here (${m.message ?? "load failed"}). You can still submit your code.` });
      }
    };
    w.onerror = () => {
      kill();
      end({ ok: false, stdout: "", stderr: "", compileError: "", exitCode: null, unavailable: "The runner stopped unexpectedly. You can still submit your code." });
    };
    w.postMessage({ source, stdin });
  });
}

export async function runCode(lang: CodeLang, source: string, stdin: string, onStatus?: (s: string) => void): Promise<RunResult> {
  if (RUNS_IN_BROWSER[lang]) return runInBrowser(lang as "python" | "javascript", source, stdin, onStatus);
  onStatus?.("Compiling and running on the server…");
  const t0 = performance.now();
  try {
    const r = await fetch("/api/code/run", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ language: lang, source, stdin }) });
    const j = (await r.json().catch(() => ({}))) as { result?: RunResult; error?: string };
    if (!r.ok || !j.result) return { ok: false, stdout: "", stderr: "", compileError: "", exitCode: null, ms: Math.round(performance.now() - t0), unavailable: j.error ?? "Could not run the code just now." };
    return j.result;
  } catch {
    return { ok: false, stdout: "", stderr: "", compileError: "", exitCode: null, ms: Math.round(performance.now() - t0), unavailable: "No connection to the runner. You can still submit your code." };
  }
}
