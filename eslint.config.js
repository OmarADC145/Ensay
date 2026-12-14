import js from '@eslint/js'
import tseslint from 'typescript-eslint'
export default [
  { ignores: ['**/dist/**', 'node_modules/**', '.ensay/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.ts', '**/*.tsx'],
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' },
      ],
    },
  },
]
