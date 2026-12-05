import type { Component } from "@earendil-works/pi-tui";

/** Empty footer component that hides Pi's native footer rows. */
export class PolanoxFooter implements Component {
  render(): string[] {
    return [];
  }

  invalidate(): void {}
}
