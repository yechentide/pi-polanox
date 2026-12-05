export function modelStatusLabel(model: { id?: string; name?: string } | undefined): string {
  const label = model?.id || model?.name || "no model";
  const parts = label.split(/[/:]/).map((part) => part.trim()).filter(Boolean);
  return parts.length > 1 ? parts[parts.length - 1]! : label;
}

export function composerLabelVisibility(width: number): {
  showBranch: boolean;
  showModel: boolean;
  showThinking: boolean;
} {
  return {
    showBranch: width >= 42,
    showModel: width >= 66,
    showThinking: width >= 32,
  };
}
