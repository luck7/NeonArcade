import js from "@eslint/js";
import globals from "globals";
import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    ignores: ["dist/", "coverage/", "node_modules/"],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ["src/**/*.ts"],
    languageOptions: {
      globals: { ...globals.browser },
    },
  },
  {
    files: ["tests/**/*.ts", "*.config.ts"],
    languageOptions: {
      globals: { ...globals.node },
    },
  },
  {
    // DESIGN.md §5: the core layer must stay renderer-agnostic (unit-testable without Phaser).
    files: ["src/core/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "phaser",
              message:
                "src/core/ must not depend on Phaser — keep game logic renderer-agnostic (DESIGN.md §5).",
            },
          ],
        },
      ],
    },
  },
);
