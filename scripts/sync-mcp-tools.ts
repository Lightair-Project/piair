// Copies Lightair's MCP tool table into src/tools/lightair-tools.json, so PiAir's Lightair tools are
// the same set MCP clients get. The table comes from lightair-core itself
// (`cargo run -p lightair-remote --example mcp-tools`), never from parsing its source.
// Run: bun scripts/sync-mcp-tools.ts [path/to/lightair-core]
import { join } from "node:path";

const core = process.argv[2] ?? join(import.meta.dir, "..", "..", "lightair-core");
const run = Bun.spawnSync(["cargo", "run", "-q", "-p", "lightair-remote", "--example", "mcp-tools"], { cwd: core, stderr: "inherit" });
if (run.exitCode !== 0) {
  console.error(`cargo couldn't print the tool table in ${core}`);
  process.exit(1);
}
const tools = JSON.parse(run.stdout.toString());
await Bun.write(join(import.meta.dir, "..", "src", "tools", "lightair-tools.json"), JSON.stringify(tools, null, 1) + "\n");
console.log(`${tools.length} tools`);
