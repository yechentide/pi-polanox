import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { getAgentDir, type ExtensionAPI } from "@earendil-works/pi-coding-agent";

type McpDeclaration = { name: string; config: unknown };
type McpFile = { servers: Record<string, unknown> };

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined;
}

function readMcpFile(path: string): McpFile {
  try {
    const stat = statSync(path);
    if (!stat.isFile() || stat.size > 1024 * 1024) return { servers: {} };
    const text = readFileSync(path, "utf8");
    const raw = asRecord(JSON.parse(text.startsWith("\uFEFF") ? text.slice(1) : text));
    const servers = asRecord(raw?.mcpServers);
    return { servers: servers ?? {} };
  } catch {
    return { servers: {} };
  }
}

function enabledFromConfig(value: unknown): boolean | null {
  const config = asRecord(value);
  if (!config || (config.enabled !== undefined && typeof config.enabled !== "boolean")) return null;
  return config.enabled !== false;
}

const namespace = (name: string): string => name.replace(/-/g, "_");

/** Count configured and extension-registered MCP servers after merging global and trusted project settings. */
export function enabledMcpCount(
  pi: ExtensionAPI,
  cwd: string,
  projectTrusted: boolean,
): number {
  const files = new Map<string, { config: unknown }>();
  const global = readMcpFile(join(getAgentDir(), "mcp.json"));
  const project = projectTrusted ? readMcpFile(join(cwd, ".pi", "mcp.json")) : { servers: {} };

  for (const [source, entries] of [["global", global.servers], ["project", project.servers]] as const) {
    for (const [name, raw] of Object.entries(entries)) {
      const entry = asRecord(raw);
      const base = asRecord(files.get(name)?.config);
      const config = source === "project" && base && entry
        && entry.command === undefined && entry.url === undefined && entry.type === undefined
        ? { ...base, ...entry }
        : raw;
      files.set(name, { config });
    }
  }

  const registered: readonly McpDeclaration[] = pi.getMcpServers();
  const fileNamespaces = new Set([...files.keys()].map(namespace));
  const rows = new Map<string, boolean | null>();
  for (const server of registered) {
    if (!fileNamespaces.has(namespace(server.name))) rows.set(server.name, enabledFromConfig(server.config));
  }
  for (const [name, server] of files) rows.set(name, enabledFromConfig(server.config));
  return [...rows.values()].filter((enabled) => enabled === true).length;
}
