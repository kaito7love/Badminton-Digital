import React from 'react';
import { describe, expect, test, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom/server';

// Kế hoạch 71 · E4: mỗi nhãn của các trang đăng nhập phải gắn với đúng một ô nhập
// (htmlFor ↔ id), để trình đọc màn hình đọc được tên ô và Playwright tìm được bằng getByLabel.
vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => ({ login: vi.fn(), register: vi.fn(), user: null }) }));
vi.mock('../../services/apiServices', () => ({ authService: {} }));
// Kế hoạch 80: các trang nằm trong CustomerLayout (header dùng giỏ hàng, chuông…) — ở đây chỉ kiểm phần biểu mẫu.
vi.mock('../../layouts/CustomerLayout', () => ({ default: ({ children }) => <main>{children}</main> }));

const { default: LoginPage } = await import('./LoginPage');
const { default: RegisterPage } = await import('./RegisterPage');
const { default: ForgotPasswordPage } = await import('./ForgotPasswordPage');
const { default: ResetPasswordPage } = await import('./ResetPasswordPage');

const render = (Page, url = '/') => renderToStaticMarkup(
  <StaticRouter location={url}><Page /></StaticRouter>,
);

const strip = (s) => s.replace(/<[^>]+>/g, '').trim();

function labelsOf(html) {
  const labels = [...html.matchAll(/<label([^>]*)>([\s\S]*?)<\/label>/g)].map(([, attrs, inner]) => ({
    htmlFor: attrs.match(/\bfor="([^"]+)"/)?.[1] ?? null,
    text: strip(inner),
  }));
  const fields = [...html.matchAll(/<(input|select|textarea)([^>]*)>/g)]
    .map(([, tag, attrs]) => ({ tag, id: attrs.match(/\bid="([^"]+)"/)?.[1] ?? null, type: attrs.match(/\btype="([^"]+)"/)?.[1] ?? null }))
    .filter((f) => f.type !== 'hidden' && f.type !== 'submit');
  return { labels, fields };
}

const PAGES = [
  ['LoginPage', LoginPage, '/login', ['Số điện thoại hoặc email', 'Mật khẩu']],
  ['RegisterPage', RegisterPage, '/register', null],
  ['ForgotPasswordPage', ForgotPasswordPage, '/forgot-password', ['Email tài khoản']],
  ['ResetPasswordPage', ResetPasswordPage, '/reset-password?token=abc', ['Mật khẩu mới', 'Xác nhận mật khẩu']],
];

describe.each(PAGES)('%s', (_name, Page, url, expectedLabels) => {
  const html = render(Page, url);
  const { labels, fields } = labelsOf(html);

  test('có nhãn và ô nhập để kiểm', () => {
    expect(labels.length).toBeGreaterThan(0);
    if (expectedLabels) expect(labels.map((l) => l.text)).toEqual(expectedLabels);
  });

  test('mỗi nhãn trỏ tới đúng một ô nhập có id đó', () => {
    for (const label of labels) {
      expect(label.htmlFor, `nhãn "${label.text}" thiếu htmlFor`).toBeTruthy();
      expect(fields.filter((f) => f.id === label.htmlFor), `nhãn "${label.text}"`).toHaveLength(1);
    }
  });

  test('mỗi ô nhập đều có nhãn trỏ tới', () => {
    const targets = new Set(labels.map((l) => l.htmlFor));
    for (const field of fields) {
      expect(field.id, `ô ${field.tag} thiếu id`).toBeTruthy();
      expect(targets.has(field.id), `ô ${field.tag}#${field.id}`).toBe(true);
    }
  });

  test('id không trùng nhau', () => {
    const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

// Kế hoạch 80: lỗi trong các trang đăng nhập / đăng ký / quên & đặt lại mật khẩu phải được trình đọc màn hình đọc lên.
import fsAlert from 'node:fs';
import pathAlert from 'node:path';
describe('lỗi biểu mẫu đăng nhập có role="alert"', () => {
  test.each(['LoginPage', 'RegisterPage', 'ForgotPasswordPage', 'ResetPasswordPage'])('%s', (name) => {
    const src = fsAlert.readFileSync(pathAlert.resolve(__dirname, `${name}.jsx`), 'utf8');
    expect(src).toMatch(/\{error && \(?\s*<p role="alert"/);
  });
});
