import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      "@typescript-eslint/no-explicit-any": "warn",
      "react/no-unescaped-entities": "warn",
      // Catalog/cart contexts intentionally seed state in effects.
      "react-hooks/set-state-in-effect": "warn",
    },
  },
  {
    // three.js objects are meant to be mutated every frame inside useFrame;
    // going through React state would re-render the scene 60 times a second.
    files: ["components/3d/**/*.{ts,tsx}"],
    rules: { "react-hooks/immutability": "off" },
  },
  globalIgnores([
    "node_modules/**",
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "scripts/**",
    "gorobo-app/**",
  ]),
]);

export default eslintConfig;
