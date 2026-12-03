import globals from 'globals';
import config from '../../packages/config/eslint/base.mjs';

export default [
  ...config,
  {
    ignores: ['dist/**'],
  },
  {
    files: ['build.mjs'],
    languageOptions: {
      globals: {
        ...globals.node,
      },
    },
  },
  {
    files: ['src/**/*.ts', 'src/**/*.tsx'],
    languageOptions: {
      globals: {
        ...globals.browser,
        ...globals.webextensions,
      },
    },
  },
];
