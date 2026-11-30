import { defineConfig } from "oxlint";
import core from "ultracite/oxlint/core";
import react from "ultracite/oxlint/react";

const zodImportMessage =
  "Declare Zod schemas in validator.ts or a schemas directory.";

export default defineConfig({
  env: core.env,
  extends: [core, react],
  ignorePatterns: core.ignorePatterns,
  rules: {
    "no-restricted-imports": [
      "error",
      {
        paths: [
          { name: "zod", allowTypeImports: true, message: zodImportMessage },
        ],
        patterns: [
          {
            group: ["zod/**"],
            allowTypeImports: true,
            message: zodImportMessage,
          },
        ],
      },
    ],
  },
  overrides: [
    {
      files: ["**/validator.ts", "**/schemas/**/*.ts"],
      rules: { "no-restricted-imports": "off" },
    },
  ],
});
