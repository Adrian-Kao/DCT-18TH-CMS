import { writeFileSync } from "node:fs";
import { openApiDocument } from "../src/lib/openapi";
writeFileSync(
  "docs/openapi.json",
  JSON.stringify(openApiDocument, null, 2) + "\n",
);
console.log("已輸出 docs/openapi.json（與 /api/openapi 共用來源）");
