export type ThinkingView = {
  lastMessage?: {
    role?: string;
    stopReason?: string;
    content?: readonly { type: string; name?: string; text?: string; thinking?: string }[];
  };
  hideThinkingBlock?: boolean;
  thinkingVisibilityOverrides?: Map<number, boolean>;
};
