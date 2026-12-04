/**
 * The version and the package name are written in four places: package.json,
 * server.json (the MCP registry), the plugin manifest and the server's own
 * handshake. A release that bumps one and forgets another publishes a plugin
 * that starts an older server, so this checks they agree.
 */

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SERVER_INFO } from "../src/server.js";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const pkg = JSON.parse(read("package.json"));
const registry = JSON.parse(read("server.json"));
const plugin = JSON.parse(read(".claude-plugin/plugin.json"));
const marketplace = JSON.parse(read(".claude-plugin/marketplace.json"));

describe("packaging", () => {
  it("uses one version everywhere", () => {
    const npxArgs: string[] = plugin.mcpServers.lichess.args;
    expect(registry.version).toBe(pkg.version);
    expect(registry.packages[0].version).toBe(pkg.version);
    expect(plugin.version).toBe(pkg.version);
    expect(SERVER_INFO.version).toBe(pkg.version);
    expect(npxArgs).toContain(`${pkg.name}@${pkg.version}`);
  });

  it("names the same package in npm, the registry and the plugin", () => {
    expect(registry.name).toBe(pkg.mcpName);
    expect(registry.packages[0].identifier).toBe(pkg.name);
    expect(marketplace.plugins.map((entry: { name: string }) => entry.name)).toContain(plugin.name);
  });
});
