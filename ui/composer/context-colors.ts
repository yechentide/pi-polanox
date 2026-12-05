import type { ThemeColor } from "@earendil-works/pi-coding-agent";

/** Shared category colors for the composer context bar and its info-dialog legend. */
export const CONTEXT_CATEGORY_COLORS = {
  "system-prompt": "mdHeading",
  skills: "syntaxNumber",
  tools: "syntaxType",
  "user-messages": "syntaxString",
  "assistant-messages": "syntaxFunction",
  "tool-calls": "syntaxKeyword",
  "tool-output": "toolOutput",
} as const satisfies Record<string, ThemeColor>;

export const CONTEXT_CATEGORY_LABELS = [
  { id: "system-prompt", label: "System Prompt" },
  { id: "skills", label: "Skills" },
  { id: "tools", label: "Tools" },
  { id: "user-messages", label: "User Messages" },
  { id: "assistant-messages", label: "Assistant Messages" },
  { id: "tool-calls", label: "Tool Calls" },
  { id: "tool-output", label: "Tool Output" },
] as const;
