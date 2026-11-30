// Bộ đếm trên MySQL THẬT (kế hoạch 77 §6 mục 3): migrate DB thử, đếm đồng thời không vượt trần, qua ngày theo giờ VN.
// Chạy: TEST_DB_NAME=<db có chữ "test"> DB_HOST/DB_USER/DB_PASSWORD... npm run test:integration
require('dotenv').config();
const path = require('path');
const { execFileSync } = require('child_process');
const { createSequelize } = require('../../src/db/sequelize');
const { createSqlUsageStore } = require('../../src/usage/usageStore');

const dbName = process.env.TEST_DB_NAME || 'assistant_service_test';
if (!/test/i.test(dbName)) throw new Error(`Từ chối chạy: DB "${dbName}" không có chữ "test".`);

const db = {
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3306),
  name: dbName,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || ''
};
let sequelize;
let clock = new Date('2026-12-01T05:00:00Z');
let store;

beforeAll(async () => {
  const admin = createSequelize({ ...db, name: '' });
  await admin.query(`DROP DATABASE IF EXISTS \`${dbName}\``);
  await admin.query(`CREATE DATABASE \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  await admin.close();
  execFileSync(process.execPath, [require.resolve('sequelize-cli/lib/sequelize'), 'db:migrate'], {
    cwd: path.join(__dirname, '..', '..'),
    env: { ...process.env, DB_NAME: dbName },
    stdio: 'pipe'
  });
  sequelize = createSequelize(db);
  store = createSqlUsageStore({ sequelize, timezone: 'Asia/Ho_Chi_Minh', now: () => clock });
}, 120000);

afterAll(async () => {
  if (sequelize) await sequelize.close();
});

test('30 request cùng lúc với trần 10 → đúng 10 được giữ', async () => {
  const results = await Promise.all(Array.from({ length: 30 }, () => store.reserveModelCall(10)));
  expect(results.filter(Boolean)).toHaveLength(10);
  expect((await store.snapshot()).modelCalls).toBe(10);
});

test('trần theo người: 8 tin cùng lúc, trần 5 → 5; người khác không bị ảnh hưởng', async () => {
  const a = await Promise.all(Array.from({ length: 8 }, () => store.reserveUserMessage(42, 5)));
  expect(a.filter(Boolean)).toHaveLength(5);
  expect(await store.reserveUserMessage(43, 5)).toBe(true);
  expect((await store.snapshot()).messages).toBe(6);
});

test('token cộng dồn', async () => {
  await store.addTokens(1000, 50);
  await store.addTokens(234, 6);
  expect(await store.snapshot()).toMatchObject({ inputTokens: 1234, outputTokens: 56 });
});

test('qua 00:00 giờ VN (17:00 UTC) → ngày mới, đếm lại từ 0', async () => {
  clock = new Date('2026-12-01T16:59:00Z');
  expect(await store.reserveModelCall(10)).toBe(false);
  clock = new Date('2026-12-01T17:00:00Z');
  expect(store.today()).toBe('2026-12-02');
  expect(await store.reserveModelCall(10)).toBe(true);
  expect(await store.reserveUserMessage(42, 5)).toBe(true);
});

test('dọn dòng cũ hơn 30 ngày', async () => {
  clock = new Date('2027-01-05T05:00:00Z');
  await store.purgeOld(30);
  const [rows] = await sequelize.query('SELECT COUNT(*) AS n FROM usage_daily');
  expect(Number(rows[0].n)).toBe(0);
});
