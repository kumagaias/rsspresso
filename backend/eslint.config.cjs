const parser = require('@typescript-eslint/parser');
const typescript = require('@typescript-eslint/eslint-plugin');

module.exports = [{
  files: ['src/**/*.ts'],
  languageOptions: { parser, ecmaVersion: 'latest', sourceType: 'module' },
  plugins: { '@typescript-eslint': typescript },
  rules: {
    'no-unreachable': 'error',
    'no-constant-condition': 'error',
    'no-duplicate-case': 'error',
  },
}];
