import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { dirname } from "node:path";

const standaloneCopies = [
  [".next/static", ".next/standalone/.next/static"],
  ["public", ".next/standalone/public"],
];

for (const [source, destination] of standaloneCopies) {
  if (!existsSync(source)) {
    throw new Error(`Required build directory does not exist: ${source}`);
  }
  mkdirSync(dirname(destination), { recursive: true });
  cpSync(source, destination, { recursive: true, force: true });
}

// The Docker image needs the full standalone tree, including its traced dependencies.
// The staged npm release package adds its own explicit runtime dependency bundle;
// this directory therefore keeps only the server output and static/public assets.
const npmRuntimeRoot = ".next/npm-runtime";
rmSync(npmRuntimeRoot, { recursive: true, force: true });

const npmRuntimeCopies = [
  [".next/standalone/server.js", `${npmRuntimeRoot}/server.js`],
  [".next/standalone/.next", `${npmRuntimeRoot}/.next`],
  [".next/standalone/public", `${npmRuntimeRoot}/public`],
];

for (const [source, destination] of npmRuntimeCopies) {
  if (!existsSync(source)) {
    throw new Error(`Required npm runtime artifact does not exist: ${source}`);
  }
  mkdirSync(dirname(destination), { recursive: true });
  cpSync(source, destination, { recursive: true, force: true });
}

console.log("Copied static/public assets into the standalone output and created the npm runtime bundle.");
