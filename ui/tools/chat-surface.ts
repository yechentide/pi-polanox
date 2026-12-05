import { Container, ScrollView, isViewportTUI, type Component, type TUI } from "@earendil-works/pi-tui";
import type { PaintedRow, ToolGroups } from "./tool-groups.ts";

export function childComponents(component: Component): Component[] {
  const stack = component as { entries?: Array<{ component?: Component }> };
  if (Array.isArray(stack.entries) && stack.entries.some((entry) => entry?.component)) {
    return stack.entries.flatMap((entry) => (entry.component ? [entry.component] : []));
  }
  const container = component as Container;
  return Array.isArray(container.children) ? container.children : [];
}

export function findPrimaryScrollView(root: Component): ScrollView | undefined {
  const seen = new Set<Component>();
  const queue = [root];
  while (queue.length > 0) {
    const node = queue.shift();
    if (!node || seen.has(node)) continue;
    seen.add(node);
    if (node instanceof ScrollView && node.primary) return node;
    queue.push(...childComponents(node));
  }
  return undefined;
}

export function findChatContainer(root: Component | undefined): Container | undefined {
  if (!root) return undefined;
  const scroll = findPrimaryScrollView(root);
  if (!scroll) return undefined;
  const content = childComponents(scroll)[0];
  if (!content || typeof (content as Container).addChild !== "function") return undefined;
  const nested = childComponents(content).filter((child) => (
    child instanceof Container && !(child instanceof ScrollView)
  ));
  const chat = nested.at(-1) ?? content;
  return typeof (chat as Container).addChild === "function" ? chat as Container : undefined;
}

export function layoutRootOf(tui: TUI | undefined): Component | undefined {
  if (!tui || !isViewportTUI(tui)) return undefined;
  return (tui as TUI & { layoutRoot?: Component }).layoutRoot;
}

/** Pi Container's cached child output, also used for native mouse routing. */
type ChildLayout = {
  width: number;
  children: readonly Component[];
  parts: readonly (readonly string[])[];
};
const GROUPING_RETRY_COOLDOWN_MS = 1000;
/** Paint grouped or native chat rows and route mouse events to their owners. */
export class ChatSurface {
  readonly container: Container;
  private readonly groups: ToolGroups;
  private readonly originalRender: Container["render"];
  private readonly originalMouse: Container["handleMouse"];
  private readonly installedRender: Container["render"];
  private readonly installedMouse: Container["handleMouse"];
  private readonly display = new Container();
  private paintedGroups: ToolGroups | undefined;
  private paintedWidth?: number;
  /** null means the press did not hit a child row; undefined means no press was seen. */
  private pressedRow?: PaintedRow | null;
  private groupingLastFaultAt = Number.NEGATIVE_INFINITY;
  private groupingRetryAt?: number;
  private disposed = false;

  private nativeLayout(width: number): ChildLayout | undefined {
    const owner = this.display as unknown as { childLines?: ChildLayout };
    const layout = owner.childLines;
    return layout?.width === width && layout.children.length === this.display.children.length ? layout : undefined;
  }

  private paintedRow(x: number, y: number, width: number): PaintedRow | undefined {
    if (width !== this.paintedWidth || y < 0) return undefined;
    if (this.paintedGroups) {
      const row = this.paintedGroups.rowOwner(y);
      return row && x >= row.inset ? row : undefined;
    }
    const layout = this.nativeLayout(width);
    if (!layout) return undefined;
    for (let index = 0; index < layout.children.length; index++) {
      const component = layout.children[index]!;
      const height = layout.parts[index]?.length;
      if (height === undefined) return undefined;
      if (y < height) return { component, y };
      y -= height;
    }
    return undefined;
  }

  constructor(container: Container, groups: ToolGroups) {
    this.container = container;
    this.groups = groups;
    if (container.render !== Container.prototype.render || container.handleMouse !== Container.prototype.handleMouse) {
      throw new Error("Unrecognized chat owner; native transcript retained");
    }
    this.originalRender = container.render;
    this.originalMouse = container.handleMouse;
    this.installedRender = width => {
      if (this.disposed) return this.originalRender.call(container, width);
      const children = container.children;
      const projected = this.display.children;
      if (projected.length !== children.length || !projected.every((child, i) => child === children[i])) {
        this.display.children = children.slice();
      }
      this.paintedGroups = undefined;
      this.paintedWidth = width;
      if (this.groupingRetryAt === undefined || performance.now() >= this.groupingRetryAt) {
        let rows: string[] | undefined;
        try { rows = this.groups.render(this.display.children, width); }
        catch { /* Paint and route this frame natively. */ }
        if (rows === undefined) {
          const now = performance.now();
          // Retry an isolated fault immediately, but remember recent faults even
          // across a successful paint so alternating failures cannot flicker freely.
          if (this.groupingRetryAt !== undefined || now - this.groupingLastFaultAt < GROUPING_RETRY_COOLDOWN_MS) {
            this.groupingRetryAt = now + GROUPING_RETRY_COOLDOWN_MS;
          }
          this.groupingLastFaultAt = now;
        } else this.groupingRetryAt = undefined;
        if (rows) {
          this.paintedGroups = this.groups;
          return rows;
        }
      }
      return this.display.render(width);
    };
    this.installedMouse = event => {
      if (this.disposed) return this.originalMouse.call(container, event);
      if (event.type === "wheel" && event.width !== this.paintedWidth) return undefined;
      if (event.button === "left") {
        if (event.type === "press") {
          this.pressedRow = this.paintedRow(event.x, event.y, event.width) ?? null;
        } else if (event.type === "click") {
          const pressedRow = this.pressedRow;
          this.pressedRow = undefined;
          // Pi resolves the click on release. Grouping can move
          // rows without scrolling; compare the painted owners without re-rendering.
          if (pressedRow !== undefined) {
            const row = this.paintedRow(event.x, event.y, event.width);
            if (!row && !pressedRow) return undefined; // Leave unowned summaries selectable by Pi.
            if (!row || !pressedRow || row.component !== pressedRow.component || row.y !== pressedRow.y) {
              return { handled: true, render: false, target: {
                component: container, originX: event.screenX - event.x, originY: event.screenY - event.y,
                width: event.width, height: event.height,
              } };
            }
          }
        }
      }
      return this.paintedGroups ? this.paintedGroups.handleMouse(event) : this.display.handleMouse(event);
    };
    try {
      container.render = this.installedRender;
      container.handleMouse = this.installedMouse;
    } catch (error) { this.dispose(); throw error; }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.container.render === this.installedRender) this.container.render = this.originalRender;
    if (this.container.handleMouse === this.installedMouse) this.container.handleMouse = this.originalMouse;
    this.display.children = [];
    this.paintedGroups = undefined;
    this.pressedRow = undefined;
  }
}
