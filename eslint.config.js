import babelParser from '@babel/eslint-parser';
import prettierConfig from 'eslint-config-prettier';
import reactPlugin from 'eslint-plugin-react';

export default [
  {
    ignores: [
      '**/node_modules/**',
      '.agents/**',
      '.claude/**',
      '.codex/**',
      '.impeccable/**',
      '.superpowers/**',
      '.taste-skill/**',
      '.visant/**',
      'src/*.bundle.js',
      'src/chunks/**',
      'service-worker.js',
      'styles/tailwind.css',
      '.test-gates/**',
      'test-results/**',
      'playwright-report/**',
      'blob-report/**',
      'dist/**',
      'tasks/prints-*/**',
      'supabase/**',
    ],
  },
  // Arquivos JavaScript e TypeScript padrão
  {
    files: ['**/*.{js,mjs,ts}'],
    languageOptions: {
      parser: babelParser,
      parserOptions: {
        requireConfigFile: false,
        babelOptions: {
          presets: ['@babel/preset-typescript'],
        },
      },
      ecmaVersion: 'latest',
      sourceType: 'module',
    },
    rules: {
      'no-unused-vars': 'off',
      'no-undef': 'off',
      'no-console': ['warn', { allow: ['warn', 'error', 'info'] }],
      'no-debugger': 'error',
      'no-duplicate-case': 'error',
      'no-empty': ['warn', { allowEmptyCatch: true }],
      // Aviso (não erro): há usos legados; todo valor interpolado deve passar por escapeHtml/escapeAttr.
      'no-restricted-syntax': [
        'warn',
        {
          selector:
            "AssignmentExpression[left.property.name='innerHTML'][right.type='TemplateLiteral'][right.expressions.length>0]",
          message:
            'innerHTML com template literal interpolado: escape todo texto do usuário com escapeHtml/escapeAttr.',
        },
      ],
    },
  },
  // Componentes e interfaces com JSX (Preact)
  {
    files: ['**/*.{jsx,tsx}'],
    plugins: {
      react: reactPlugin,
    },
    languageOptions: {
      parser: babelParser,
      parserOptions: {
        requireConfigFile: false,
        babelOptions: {
          presets: [
            '@babel/preset-typescript',
            ['@babel/preset-react', { runtime: 'automatic', importSource: 'preact' }],
          ],
        },
      },
      ecmaVersion: 'latest',
      sourceType: 'module',
    },
    settings: {
      react: {
        version: '18.0',
      },
    },
    rules: {
      'react/jsx-uses-vars': 'error',
      'react/jsx-uses-react': 'off',
      'react/react-in-jsx-scope': 'off',
      'no-unused-vars': 'off',
      'no-undef': 'off',
      'no-console': ['warn', { allow: ['warn', 'error', 'info'] }],
      'no-debugger': 'error',
      'no-duplicate-case': 'error',
      'no-empty': ['warn', { allowEmptyCatch: true }],
    },
  },
  // Scripts de terminal / ferramentas CLI
  {
    files: ['scripts/**/*.{js,mjs}'],
    rules: {
      'no-console': 'off',
    },
  },
  // Proíbe innerHTML com template literal interpolado em src/
  {
    files: ['src/**/*.{js,mjs,ts,tsx}'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector:
            "AssignmentExpression[left.property.name='innerHTML'][right.type='TemplateLiteral'][right.expressions.length>0]",
          message:
            'Proibido atribuir innerHTML com template literal em src/; use componentes Preact (.tsx).',
        },
      ],
    },
  },
  prettierConfig,
];
