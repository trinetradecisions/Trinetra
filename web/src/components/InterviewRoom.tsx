"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import Interview from "./Interview";
import ReportView from "./ReportView";
import { Notice } from "./ui";
import type { PastMemory, Profile, SavedInterview } from "@/lib/types";

/** Runs one interview, then opens its saved report. */
export default function InterviewRoom(props: {
  profile: Profile;
  past: PastMemory | null;
  level: 1 | 2 | 3;
  focus: string[];
  dreamJob?: { title: string; company: string } | null;
  creditsLeft?: number | null;
  taster?: boolean;
}) {
  const router = useRouter();
  const [unsaved, setUnsaved] = useState<SavedInterview | null>(null);
  if (unsaved)
    return (
      <div className="space-y-4">
        <Notice tone="warn">Your report is ready, but it could not be saved to your history. Save it as a PDF if you want to keep it.</Notice>
        <ReportView data={unsaved} level={props.level} />
      </div>
    );
  return (
    <Interview
      {...props}
      onDone={({ id, saved }) => {
        if (id) {
          router.push(`/reports/${id}`);
          router.refresh();
        } else setUnsaved(saved);
      }}
      onQuit={() => router.push("/dashboard")}
    />
  );
}
