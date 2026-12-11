// Stage the same API and schema for the isolated site's own database and stores.
// Keep its auth probe and Kannada translation handler exactly as deployed.
import { cpSync, readdirSync, copyFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
if (process.env.SITE_ID !== "b7911757-f272-4744-b704-1294f04e7a63") {
  throw new Error("Expected isolated iOS test site");
}
execFileSync("npm", ["ci", "--no-audit"], {cwd:"..", stdio:"inherit"});
cpSync("../netlify/database", "netlify/database", {recursive:true});
for (const file of readdirSync("../netlify/functions")) {
  if (!file.endsWith(".mts") || file.startsWith("native-")) continue;
  copyFileSync("../netlify/functions/" + file, "netlify/functions/" + file);
}
cpSync("../netlify/lib", "netlify/lib", {recursive:true});
cpSync("../db", "db", {recursive:true});
