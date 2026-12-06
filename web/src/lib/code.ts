/**
 * Coding answers in the interview: shared types and limits (client and server).
 *
 * Where code runs:
 *   python, javascript   in the student's own browser (Pyodide WebAssembly / a Web Worker): free, no limits, instant
 *                        after the first load. See lib/code-runner.ts.
 *   c, cpp, java         on the free Wandbox compile service through /api/code/run (lib/code-server.ts). It is
 *                        best-effort: busy at times, so failures are retried and then reported plainly.
 * Running is optional: Emma reads and judges the code either way, and the report shows it.
 */

export const CODE_LANGS = ["python", "cpp", "java", "c", "javascript"] as const;
export type CodeLang = (typeof CODE_LANGS)[number];

export const LANG_LABEL: Record<CodeLang, string> = {
  python: "Python",
  cpp: "C++",
  java: "Java",
  c: "C",
  javascript: "JavaScript",
};

/** Runs in the browser (true) or on the cloud runner (false). */
export const RUNS_IN_BROWSER: Record<CodeLang, boolean> = { python: true, javascript: true, cpp: false, java: false, c: false };

export const MAX_CODE = 20_000;
export const MAX_STDIN = 5_000;
export const MAX_OUTPUT = 4_000;

export const STARTER: Record<CodeLang, string> = {
  python: "def solve():\n    # read input with input()\n    pass\n\nsolve()\n",
  cpp: "#include <bits/stdc++.h>\nusing namespace std;\n\nint main() {\n    // read input with cin\n    return 0;\n}\n",
  java: "import java.util.*;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        // read input with sc\n    }\n}\n",
  c: "#include <stdio.h>\n\nint main() {\n    // read input with scanf\n    return 0;\n}\n",
  javascript: "// read input lines with input()\nfunction solve() {\n}\n\nsolve();\n",
};

export interface RunResult {
  ok: boolean;
  stdout: string;
  stderr: string;
  /** Compile errors (C, C++, Java). */
  compileError: string;
  exitCode: number | null;
  ms: number;
  /** The runner could not run it at all (busy, timeout, failed to load). */
  unavailable?: string;
  timedOut?: boolean;
}

/** What the student hands in with an answer. */
export interface CodeSubmission {
  language: CodeLang;
  source: string;
  stdin: string;
  /** Last run, if they ran it. */
  run: { ok: boolean; output: string; error: string } | null;
}

const cap = (s: string, n: number) => (s.length > n ? `${s.slice(0, n)}\n… (cut)` : s);

/** The code as the interviewer and the scorer read it. */
export function codeForPrompt(c: CodeSubmission | null | undefined) {
  if (!c) return "";
  const run = c.run
    ? c.run.ok
      ? `It ran${c.stdin ? ` on input ${JSON.stringify(cap(c.stdin, 200))}` : ""} and printed: ${JSON.stringify(cap(c.run.output, 600))}`
      : `It did not run cleanly: ${JSON.stringify(cap(c.run.error || c.run.output, 600))}`
    : "They did not run it.";
  return `\nCode they wrote (${LANG_LABEL[c.language]}):\n\`\`\`\n${cap(c.source, 6000)}\n\`\`\`\n${run}`;
}

export function readCodeSubmission(raw: unknown): CodeSubmission | null {
  const r = (raw ?? null) as Record<string, unknown> | null;
  if (!r || typeof r.source !== "string" || !r.source.trim()) return null;
  const language = CODE_LANGS.includes(r.language as CodeLang) ? (r.language as CodeLang) : "python";
  const run = r.run as Record<string, unknown> | null | undefined;
  return {
    language,
    source: r.source.slice(0, MAX_CODE),
    stdin: typeof r.stdin === "string" ? r.stdin.slice(0, MAX_STDIN) : "",
    run:
      run && typeof run === "object"
        ? { ok: run.ok === true, output: String(run.output ?? "").slice(0, MAX_OUTPUT), error: String(run.error ?? "").slice(0, MAX_OUTPUT) }
        : null,
  };
}
