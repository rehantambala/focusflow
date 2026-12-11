import js from "@eslint/js"; import globals from "globals";
// Looks for real faults (undefined names, unused code). It does not police style.
export default [
  { ignores: ["uploads/**", ".test-uploads/**"] }, js.configs.recommended,
  { files: ["**/*.{js,mjs}"], languageOptions: { ecmaVersion: 2024, sourceType: "module", globals: globals.node },
    rules: { "no-control-regex": "off", /* input cleaning removes control characters on purpose */ "no-unused-vars": ["warn", { args: "none", caughtErrors: "none", varsIgnorePattern: "^_" }], "no-empty": ["error", { allowEmptyCatch: true }] } },
];
