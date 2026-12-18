"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Card, Input, Notice } from "./ui";

/** Download my data and Delete my account (the student's rights under the DPDP Act). */
export default function AccountData() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const remove = async () => {
    setBusy(true);
    setError("");
    const r = await fetch("/api/account/delete", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ confirm: typed }) }).catch(() => null);
    if (r?.ok) {
      router.replace("/");
      router.refresh();
      return;
    }
    const j = r ? await r.json().catch(() => ({})) : {};
    setError(j.error || "Could not delete your account. Please try again.");
    setBusy(false);
  };

  return (
    <Card className="space-y-4">
      <div>
        <h2 className="text-[15px] font-semibold">Your data</h2>
        <p className="mt-1 text-sm text-muted">Download everything we hold about you, or delete your account.</p>
      </div>
      <div className="flex flex-wrap gap-3">
        <a href="/api/account/export" className="inline-flex items-center rounded-full border border-line bg-white/70 px-4 py-2 text-sm font-medium hover:border-brand/40">
          Download my data
        </a>
        {!open && (
          <Button variant="ghost" className="text-bad" onClick={() => setOpen(true)}>
            Delete my account
          </Button>
        )}
      </div>
      {open && (
        <div className="space-y-3 rounded-2xl border border-bad/30 bg-white/70 p-4">
          <p className="text-sm">
            This permanently deletes your profile, resume, test results, plans and interviews. It cannot be undone. Unused paid interviews are lost; ask
            for a refund first if you are within 7 days of buying.
          </p>
          <label className="block text-sm">
            <span className="mb-1.5 block text-muted">Type DELETE to confirm</span>
            <Input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
          </label>
          {error && <Notice tone="bad">{error}</Notice>}
          <div className="flex gap-2">
            <Button variant="danger" disabled={typed !== "DELETE" || busy} onClick={() => void remove()}>
              {busy ? "Deleting…" : "Delete my account for good"}
            </Button>
            <Button variant="ghost" onClick={() => (setOpen(false), setTyped(""))}>
              Cancel
            </Button>
          </div>
        </div>
      )}
    </Card>
  );
}
