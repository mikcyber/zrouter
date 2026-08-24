import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const stage = join(root, "dist", "npm");
const sourceManifest = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));

function copy(relativeSource, relativeDestination = relativeSource) {
  const source = join(root, relativeSource);
  const destination = join(stage, relativeDestination);
  if (!existsSync(source)) throw new Error(`Required release artifact does not exist: ${relativeSource}. Run npm run build first.`);
  mkdirSync(dirname(destination), { recursive: true });
  cpSync(source, destination, { recursive: true, force: true });
}

function createTracedPrismaExternalShims() {
  const tracedRoot = join(root, ".next", "npm-runtime", ".next", "node_modules", "@prisma");
  if (!existsSync(tracedRoot)) throw new Error("Required traced Prisma externals are missing. Run npm run build first.");

  const destinationRoot = join(stage, "prisma-runtime");
  mkdirSync(destinationRoot, { recursive: true });
  let shimCount = 0;
  for (const name of readdirSync(tracedRoot)) {
    if (!name.startsWith("client-")) continue;
    const shimDirectory = join(destinationRoot, name);
    mkdirSync(shimDirectory, { recursive: true });
    // Next traces this dependency as a renamed link to @prisma/client. The
    // package already installs @prisma/client, so a forwarding shim preserves
    // the traced module name without duplicating Prisma engines in the tarball.
    writeFileSync(join(shimDirectory, "package.json"), `${JSON.stringify({ name: `@prisma/${name}`, private: true, main: "index.js" }, null, 2)}\n`);
    writeFileSync(join(shimDirectory, "index.js"), 'module.exports = require("@prisma/client");\n');
    shimCount += 1;
  }
  if (shimCount === 0) throw new Error("No traced Prisma client external was found. Run npm run build first.");
}

rmSync(stage, { recursive: true, force: true });

for (const entry of [
  ["bin"],
  [".next/npm-runtime"],
  ["prisma/schema.prisma"],
  ["README.md"],
  ["LICENSE"],
]) {
  copy(...entry);
}
createTracedPrismaExternalShims();

// Keep this list limited to modules referenced by the traced standalone server
// plus the Prisma CLI used during first-time setup. npm resolves their complete
// transitive graph for the current operating system, including the right native
// Prisma and Sharp binaries for Windows or Linux.
const runtimeDependencies = ["@prisma/client", "next", "prisma", "react", "react-dom", "sharp", "z-ai-web-dev-sdk"];
const manifest = {
  name: sourceManifest.name,
  version: sourceManifest.version,
  description: sourceManifest.description,
  license: sourceManifest.license,
  author: sourceManifest.author,
  keywords: sourceManifest.keywords,
  bin: sourceManifest.bin,
  repository: sourceManifest.repository,
  bugs: sourceManifest.bugs,
  homepage: sourceManifest.homepage,
  publishConfig: sourceManifest.publishConfig,
  engines: sourceManifest.engines,
  dependencies: Object.fromEntries(runtimeDependencies.map((name) => [name, sourceManifest.dependencies[name]])),
  files: ["bin/", ".next/npm-runtime/", "prisma-runtime/", "prisma/schema.prisma", "README.md", "LICENSE"],
};

writeFileSync(join(stage, "package.json"), `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`Prepared self-contained npm release package in ${stage}.`);
