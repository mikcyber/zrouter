process.env.PORT ??= "20128";

import("../.next/standalone/server.js").catch((error) => {
  console.error("Failed to start standalone server", error);
  process.exitCode = 1;
});
