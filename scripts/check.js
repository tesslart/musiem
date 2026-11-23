const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const root = path.join(__dirname, "..");
let errors = 0,
  count = 0;
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(file);
    else if (/\.(?:js|cjs)$/.test(file)) {
      count++;
      const result = spawnSync(process.execPath, ["--check", file], {
        encoding: "utf8",
      });
      if (result.status !== 0) {
        errors++;
        console.error(result.stderr);
      }
    }
  }
}
for (const dir of ["server", "client/js", "scripts", "tests"])
  if (fs.existsSync(path.join(root, dir))) walk(path.join(root, dir));
for (const file of fs
  .readdirSync(path.join(root, "client"))
  .filter((f) => f.endsWith(".html"))) {
  const html = fs.readFileSync(path.join(root, "client", file), "utf8");
  for (const match of html.matchAll(
    /(?:href|src)="(\/[^"?#]*)(?:[?#][^"]*)?"/g,
  )) {
    const target = match[1];
    if (target.startsWith("/uploads/")) continue;
    if (!fs.existsSync(path.join(root, "client", target))) {
      errors++;
      console.error(`${file}: broken link ${target}`);
    }
  }
}
console.log(
  `${count} JavaScript files checked; local HTML links checked; ${errors} errors.`,
);
process.exitCode = errors ? 1 : 0;
