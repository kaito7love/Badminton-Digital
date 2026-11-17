const js = require('@eslint/js');
const globals = require('globals');

// Cấu hình tối thiểu (kế hoạch 48): luật khuyến nghị của ESLint, không Prettier (không format lại cả repo).
module.exports = [
  // docs/ui-prototype là mẫu chạy trên trình duyệt, không phải code của service
  { ignores: ['node_modules/', 'coverage/', '.keys/', 'docs/'] },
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
    files: ['migrations/**/*.js', 'src/migrations/**/*.js'],
    rules: { 'no-unused-vars': ['error', { args: 'none', varsIgnorePattern: '^_', caughtErrors: 'none' }] }
  },
  {
    files: ['tests/**/*.js'],
    languageOptions: { globals: { ...globals.jest } }
  }
];
