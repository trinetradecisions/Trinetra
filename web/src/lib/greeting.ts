import type { PastMemory, Profile } from "./types";

export const INTERVIEWER = "Emma";

/** Opens with small talk; the plan is prepared while the student answers. */
export function greetingFor(p: Profile, past: PastMemory | null): string {
  const name = p.name ? p.name.trim().split(/\s+/)[0] : "";
  if (past?.interviews) return `Hi${name ? " " + name : ""}, ${INTERVIEWER} again. How have you been?`;
  return `Hi${name ? " " + name : ""}, I'm ${INTERVIEWER}. I'll be taking your interview today. How are you doing?`;
}

/** Said right after the small talk if the reply could not be generated. */
export const LETS_START = "Okay. It'll be about fifteen minutes, mostly about your own work. Let's start.";
