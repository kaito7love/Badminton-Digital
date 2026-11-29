const js = require('@eslint/js');
const globals = require('globals');

// Cấu hình tối thiểu (kế hoạch 48): luật khuyến nghị của ESLint, không Prettier (không format lại cả repo).
module.exports = [
  { ignores: ['node_modules/', 'coverage/', 'coverage-security/', 'public/', '.keys/'] },
  js.configs.recommended,
  {
    files: ['**/*.js'],
    languageOptions: { ecmaVersion: 'latest', sourceType: 'commonjs', globals: { ...globals.node } },
    rules: {
      'no-unused-vars': ['error', { varsIgnorePattern: '^_', argsIgnorePattern: '^_', caughtErrors: 'none', ignoreRestSiblings: true }]
    }
  },
  {
    // Chữ ký chuẩn của sequelize-cli: up(queryInterface, Sequelize) — tham số cuối thường không dùng.
    files: ['src/migrations/**/*.js', 'src/seeders/**/*.js'],
    rules: { 'no-unused-vars': ['error', { args: 'none', varsIgnorePattern: '^_', caughtErrors: 'none' }] }
  },
  {
    files: ['tests/**/*.js', 'tests-security/**/*.js'],
    languageOptions: { globals: { ...globals.jest } }
  }
];
