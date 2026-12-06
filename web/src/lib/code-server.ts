import "server-only";
import { MAX_OUTPUT, type CodeLang, type RunResult } from "./code";

/*
 * C, C++ and Java run on Wandbox (https://wandbox.org), a free public compile service with no API key.
 * Measured on 2026-12-06: about 60% of single attempts succeed, 5-40 s each ("OCI runtime error: Resource temporarily
 * unavailable" when it is busy). So: retry on that error, stop at a total budget, and say "busy" plainly.
 * For dependable runs, self-host Piston or Judge0 later (needs a server: owner's call). Code is sent with save=false.
 */

const API = "https://wandbox.org/api";
const PREFERRED: Record<"c" | "cpp" | "java", RegExp[]> = {
  cpp: [/^gcc-13\.\d+\.\d+$/, /^gcc-1\d\.\d+\.\d+$/, /^clang-1\d\.\d+\.\d+$/],
  c: [/^gcc-13\.\d+\.\d+-c$/, /^gcc-1\d\.\d+\.\d+-c$/, /^clang-1\d\.\d+\.\d+-c$/],
  java: [/^openjdk-jdk-21/, /^openjdk-jdk-2\d/],
};
const FALLBACK = { cpp: "gcc-13.2.0", c: "gcc-13.2.0-c", java: "openjdk-jdk-21+35" };
const OPTIONS: Record<string, string> = { cpp: "-std=c++17\n-O2", c: "-std=c11\n-O2", java: "" };

let compilers: { at: number; names: string[] } | null = null;

async function compilerFor(lang: "c" | "cpp" | "java") {
  if (!compilers || Date.now() - compilers.at > 6 * 3600_000) {
    try {
      const r = await fetch(`${API}/list.json`, { headers: { "user-agent": "trinetra-code-runner" }, signal: AbortSignal.timeout(8000) });
      const list = (await r.json()) as { name: string }[];
      compilers = { at: Date.now(), names: list.map((x) => x.name) };
    } catch {
      compilers = { at: Date.now() - 5 * 3600_000, names: [] }; // retry the list in an hour
    }
  }
  for (const re of PREFERRED[lang]) {
    const hit = compilers.names.find((n) => re.test(n));
    if (hit) return hit;
  }
  return FALLBACK[lang];
}

/** Wandbox runs Java from prog.java, so a public top-level class would not compile. Make it package-private. */
const javaFix = (src: string) => src.replace(/^(\s*)public\s+((?:final\s+|abstract\s+)*)class\s+/m, "$1$2class ");

const cap = (s: unknown) => String(s ?? "").slice(0, MAX_OUTPUT);
const BUSY = /OCI runtime error|Resource temporarily unavailable|crun:/i;

export async function runRemote(lang: Exclude<CodeLang, "python" | "javascript">, source: string, stdin: string): Promise<RunResult> {
  const compiler = await compilerFor(lang);
  const code = lang === "java" ? javaFix(source) : source;
  const started = Date.now();
  const budget = 45_000;
  let lastErr = "";
  for (let attempt = 0; attempt < 3 && Date.now() - started < budget - 5000; attempt++) {
    if (attempt) await new Promise((r) => setTimeout(r, 1200 * attempt));
    try {
      const r = await fetch(`${API}/compile.json`, {
        method: "POST",
        headers: { "content-type": "application/json", "user-agent": "trinetra-code-runner" },
        body: JSON.stringify({ compiler, code, stdin, "compiler-option-raw": OPTIONS[lang], save: false }),
        signal: AbortSignal.timeout(Math.max(5000, budget - (Date.now() - started))),
      });
      if (!r.ok) {
        lastErr = `runner returned ${r.status}`;
        continue;
      }
      const j = (await r.json()) as Record<string, string>;
      const compileError = cap(j.compiler_error);
      if (BUSY.test(compileError) || BUSY.test(j.program_error ?? "")) {
        lastErr = "busy";
        continue;
      }
      const status = j.status === undefined || j.status === "" ? null : Number(j.status);
      const signal = j.signal ?? "";
      const timedOut = /kill|SIGXCPU|SIGKILL/i.test(signal);
      return {
        ok: status === 0 && !signal,
        stdout: cap(j.program_output),
        stderr: cap(j.program_error) + (signal ? `\n(stopped: ${signal})` : ""),
        compileError: status !== 0 && !j.program_output && !j.program_error ? compileError : "",
        exitCode: Number.isFinite(status) ? status : null,
        ms: Date.now() - started,
        timedOut,
      };
    } catch (e) {
      lastErr = (e as Error).name === "TimeoutError" ? "timeout" : (e as Error).message;
    }
  }
  console.warn(`[code] wandbox ${lang} failed after retries: ${lastErr}`);
  return {
    ok: false,
    stdout: "",
    stderr: "",
    compileError: "",
    exitCode: null,
    ms: Date.now() - started,
    unavailable: "The code runner is busy right now. Your code is safe: you can still submit it, and the interviewer will read it.",
  };
}
