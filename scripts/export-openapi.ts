import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { format } from "prettier";
import SwaggerParser from "@apidevtools/swagger-parser";
import { openApiDocument } from "../src/lib/openapi";
import { renderApiDocument } from "./api-document";

const require = createRequire(import.meta.url);
const vendor = dirname(require.resolve("swagger-ui-dist/package.json"));
const readVendor = (name: string) => readFileSync(join(vendor, name), "utf8");
// Resolve references before rendering: Swagger's OpenAPI 3.1 resolver cannot
// evaluate file:// document references. Keep the original contract for download.
const displaySpec = await SwaggerParser.validate(
  structuredClone(openApiDocument) as never,
  { resolve: { external: false }, dereference: { circular: false } },
);
writeFileSync(
  new URL("../docs/openapi.json", import.meta.url),
  await format(JSON.stringify(openApiDocument), { parser: "json" }),
);
writeFileSync(
  new URL("../api.html", import.meta.url),
  renderApiDocument({
    displaySpec,
    css: readVendor("swagger-ui.css"),
    bundle: readVendor("swagger-ui-bundle.js"),
    licenses: ["NOTICE", "LICENSE", "swagger-ui-bundle.js.LICENSE.txt"]
      .map((name) => `${name}\n${readVendor(name)}`)
      .join("\n\n"),
  }),
);
console.log("已輸出 api.html（含離線 Swagger 資源）與 docs/openapi.json。");
