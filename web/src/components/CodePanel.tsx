"use client";

import { cpp } from "@codemirror/lang-cpp";
import { java } from "@codemirror/lang-java";
import { javascript } from "@codemirror/lang-javascript";
import { python } from "@codemirror/lang-python";
import CodeMirror from "@uiw/react-codemirror";
import { useMemo, useState } from "react";
import { CODE_LANGS, LANG_LABEL, MAX_CODE, MAX_STDIN, RUNS_IN_BROWSER, STARTER, type CodeLang, type CodeSubmission, type RunResult } from "@/lib/code";
import { runCode } from "@/lib/code-runner";
import { INTERVIEWER } from "@/lib/greeting";
import { Button } from "./ui";

const EXT = { python: python(), javascript: javascript(), cpp: cpp(), c: cpp(), java: java() } as const;
const LANG_KEY = "trinetra.code.lang";

/**
 * The interview's code panel: pick a language, write, optionally run with your own input, then hand the code in with
 * the answer. Code per language is kept while the interview lasts, so a follow-up can build on it.
 */
export default function CodePanel({
  canSubmit,
  onSubmit,
  onClose,
}: {
  /** True while the interviewer is waiting for an answer. */
  canSubmit: boolean;
  onSubmit: (c: CodeSubmission) => void;
  onClose: () => void;
}) {
  const [lang, setLang] = useState<CodeLang>(() => {
    const saved = typeof window !== "undefined" ? (localStorage.getItem(LANG_KEY) as CodeLang | null) : null;
    return saved && CODE_LANGS.includes(saved) ? saved : "python";
  });
  const [sources, setSources] = useState<Record<CodeLang, string>>({ ...STARTER });
  const [stdin, setStdin] = useState("");
  const [showInput, setShowInput] = useState(false);
  const [running, setRunning] = useState(false);
  const [status, setStatus] = useState("");
  const [result, setResult] = useState<RunResult | null>(null);
  const extensions = useMemo(() => [EXT[lang]], [lang]);
  const source = sources[lang];
  const edited = source.trim() !== STARTER[lang].trim();

  const pick = (l: CodeLang) => {
    setLang(l);
    setResult(null);
    localStorage.setItem(LANG_KEY, l);
  };

  const run = async () => {
    setRunning(true);
    setResult(null);
    const r = await runCode(lang, source, stdin, setStatus);
    setResult(r);
    setStatus("");
    setRunning(false);
  };

  const submit = () => {
    const runInfo = result && !result.unavailable ? { ok: result.ok, output: result.stdout, error: result.compileError || result.stderr } : null;
    onSubmit({ language: lang, source: source.slice(0, MAX_CODE), stdin, run: runInfo });
  };

  return (
    <section className="glass-strong flex w-full max-w-3xl flex-col gap-3 rounded-[24px] p-3 sm:p-4" aria-label="Code editor">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Language">
          {CODE_LANGS.map((l) => (
            <button
              key={l}
              type="button"
              role="radio"
              aria-checked={l === lang}
              onClick={() => pick(l)}
              className={`rounded-full px-3 py-1 text-xs font-medium transition ${l === lang ? "bg-ink text-white" : "bg-white/70 text-muted hover:text-ink"}`}
            >
              {LANG_LABEL[l]}
            </button>
          ))}
        </div>
        <button type="button" onClick={onClose} className="ml-auto rounded-full px-3 py-1 text-xs font-medium text-muted hover:bg-white/70 hover:text-ink">
          Hide editor
        </button>
      </div>

      <div className="overflow-hidden rounded-2xl border border-white/90 bg-white text-[13px]">
        <CodeMirror
          value={source}
          height="min(42vh, 360px)"
          extensions={extensions}
          onChange={(v) => setSources((s) => ({ ...s, [lang]: v.slice(0, MAX_CODE) }))}
          basicSetup={{ foldGutter: false, highlightActiveLineGutter: true, autocompletion: false }}
          aria-label={`${LANG_LABEL[lang]} code`}
        />
      </div>

      {showInput && (
        <label className="block">
          <span className="text-xs font-medium text-muted">Input (what your program reads)</span>
          <textarea
            value={stdin}
            onChange={(e) => setStdin(e.target.value.slice(0, MAX_STDIN))}
            className="mt-1 h-16 w-full rounded-xl border border-white/90 bg-white/80 p-2 font-mono text-xs outline-none focus:border-brand/50"
            placeholder={"e.g.\n5\n1 2 3 4 5"}
          />
        </label>
      )}

      {(result || status) && (
        <div className="max-h-40 overflow-auto rounded-xl bg-ink/[0.04] p-3 font-mono text-xs leading-relaxed" aria-live="polite">
          {status && <p className="text-muted">{status}</p>}
          {result?.unavailable && <p className="text-warn">{result.unavailable}</p>}
          {result && !result.unavailable && (
            <>
              {result.compileError && <pre className="whitespace-pre-wrap text-bad">{result.compileError}</pre>}
              {result.stdout && <pre className="whitespace-pre-wrap">{result.stdout}</pre>}
              {result.stderr && <pre className="whitespace-pre-wrap text-bad">{result.stderr}</pre>}
              {!result.stdout && !result.stderr && !result.compileError && <p className="text-muted">(no output)</p>}
              <p className="mt-1 text-[11px] text-muted">
                {result.ok ? "Finished" : result.timedOut ? "Stopped" : "Ended with an error"} in {(result.ms / 1000).toFixed(1)} s
              </p>
            </>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="secondary" className="px-4 py-2 text-xs" onClick={() => void run()} disabled={running || !source.trim()}>
          {running ? "Running…" : "Run"}
        </Button>
        <button type="button" onClick={() => setShowInput(!showInput)} className="rounded-full px-3 py-2 text-xs font-medium text-muted hover:text-ink">
          {showInput ? "Hide input" : "Add input"}
        </button>
        <span className="hidden text-[11px] text-muted sm:inline">{RUNS_IN_BROWSER[lang] ? "Runs in your browser" : "Runs on a free shared server, can be slow"}</span>
        <Button type="button" className="ml-auto bg-ok px-4 py-2 text-xs" onClick={submit} disabled={!canSubmit || !edited}>
          Submit code
        </Button>
      </div>
      {!canSubmit && <p className="text-[11px] text-muted">You can submit once {INTERVIEWER} finishes speaking.</p>}
    </section>
  );
}
