import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import react from 'eslint-plugin-react';

// Cấu hình tối thiểu (kế hoạch 48): luật khuyến nghị của ESLint + hai luật hooks kinh điển.
// Cố ý không bật bộ luật "React Compiler" của react-hooks v7 và không có Prettier (không format lại cả repo).
export default [
  { ignores: ['dist/', 'node_modules/', 'coverage/'] },
  js.configs.recommended,
  {
    files: ['**/*.{js,jsx}'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: { ...globals.browser },
      parserOptions: { ecmaFeatures: { jsx: true } }
    },
    plugins: { react, 'react-hooks': reactHooks, 'react-refresh': reactRefresh },
    rules: {
      // Chỉ để ESLint hiểu <Component /> là đang dùng biến (không bật cả bộ luật React).
      'react/jsx-uses-vars': 'error',
      'react/jsx-uses-react': 'off',
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      'no-unused-vars': ['error', { varsIgnorePattern: '^(React|_)', argsIgnorePattern: '^_', caughtErrors: 'none' }]
    }
  },
  // `alert()` bị cấm (kế hoạch 50, B1): dùng `toast` hoặc `InlineNotice`. Chỉ cấm alert — `confirm()`/`prompt()` còn dùng
  // ở nhiều trang xác nhận xoá, thay chúng cần một hộp xác nhận riêng (việc khác).
  {
    files: ['src/**/*.{js,jsx}'],
    rules: {
      'no-restricted-syntax': ['error',
        { selector: "CallExpression[callee.name='alert']", message: 'Không dùng alert(): dùng toast (utils/toast) hoặc InlineNotice.' },
        { selector: "CallExpression[callee.object.name='window'][callee.property.name='alert']", message: 'Không dùng window.alert(): dùng toast (utils/toast) hoặc InlineNotice.' },
        { selector: "CallExpression[callee.name=/^(confirm|prompt)$/]", message: 'Không dùng confirm()/prompt(): dùng confirmDialog/promptDialog (utils/confirmDialog).' },
        { selector: "CallExpression[callee.object.name='window'][callee.property.name=/^(confirm|prompt)$/]", message: 'Không dùng window.confirm()/prompt(): dùng confirmDialog/promptDialog (utils/confirmDialog).' }
      ]
    }
  },
  // Trang Cài đặt admin chưa làm xong nên chủ dự án loại khỏi B1 — gỡ khối này khi làm trang đó.
  { files: ['src/pages/Settings/SettingsPage.jsx'], rules: { 'no-restricted-syntax': 'off' } },
  {
    files: ['**/*.test.{js,jsx}', '*.config.js'],
    languageOptions: { globals: { ...globals.node } }
  }
];
