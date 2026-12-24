import js from "@eslint/js"; import globals from "globals"; import react from "eslint-plugin-react"; import hooks from "eslint-plugin-react-hooks";
// Looks for real faults (undefined names, unused code, hooks used in the wrong place). It does not police style.
export default [
  { ignores: ["dist/**"] }, js.configs.recommended,
  { files: ["src/**/*.{js,jsx}", "tests/**/*.js"], languageOptions: { ecmaVersion: "latest", sourceType: "module", parserOptions: { ecmaFeatures: { jsx: true } }, globals: { ...globals.browser, ...globals.node } },
    plugins: { react, "react-hooks": hooks },
    rules: { "react/jsx-uses-vars": "error", "react/jsx-uses-react": "off", "react-hooks/rules-of-hooks": "error",
      "no-unused-vars": ["warn", { args: "none", caughtErrors: "none", varsIgnorePattern: "^_" }], "no-empty": ["error", { allowEmptyCatch: true }] } },
  { files: ["vite.config.js", "eslint.config.js"], languageOptions: { globals: globals.node } },
];
