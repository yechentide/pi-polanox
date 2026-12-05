import { copyToClipboard, type ExtensionContext, type KeybindingsManager } from "@earendil-works/pi-coding-agent";
import type { EditorTheme, TUI } from "@earendil-works/pi-tui";
import { showUsage } from "../usage/dialog.ts";
import type { UsageTiming } from "../usage/snapshot.ts";
import type { ContextComposition } from "./context-usage.ts";
import { ComposerEditor, COMPOSER_PADDING_X, type ComposerSource } from "./composer-editor.ts";

type ComposerInstallerOptions = {
  getContext: () => ExtensionContext | undefined;
  getSource: (ctx: ExtensionContext) => ComposerSource;
  getTiming: () => UsageTiming;
  getComposition: (ctx: ExtensionContext) => ContextComposition;
  onMount: (tui: TUI) => void;
  attachEditor: (editor: ComposerEditor) => void;
};

/** Keep dialog state across editor recreation and bind editor-specific interactions. */
export function createComposerInstaller(options: ComposerInstallerOptions): (ctx: ExtensionContext) => void {
  let closeUsageDialog: (() => void) | undefined;
  return (ctx) => {
    ctx.ui.setEditorComponent((tui: TUI, editorTheme: EditorTheme, keybindings: KeybindingsManager) => {
      options.onMount(tui);
      const source = () => options.getSource(options.getContext() ?? ctx);
      const editor = new ComposerEditor(
        tui,
        editorTheme,
        keybindings,
        source,
        { paddingX: COMPOSER_PADDING_X, autocompleteMaxVisible: 8, embedWorkingStatus: true }
      );
      editor.onContextClick = () => {
        if (closeUsageDialog) return;
        const usageContext = options.getContext() ?? ctx;
        const composition = options.getComposition(usageContext);
        void showUsage(usageContext, { ...options.getTiming(), composition }, (close) => { closeUsageDialog = close; });
      };
      editor.onDialogOutsideClick = () => {
        if (!closeUsageDialog) return false;
        closeUsageDialog();
        return true;
      };
      editor.onCopyAll = async (text) => {
        try {
          await copyToClipboard(text);
          const flash = Reflect.get(tui as object, "flash");
          if (typeof flash === "function") flash.call(tui, "Copied!");
          else ctx.ui.notify("Copied!", "info");
          return true;
        } catch {
          ctx.ui.notify("Could not copy input", "error");
          return false;
        }
      };
      options.attachEditor(editor);
      return editor;
    });
  };
}
