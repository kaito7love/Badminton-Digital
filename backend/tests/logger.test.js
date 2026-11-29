const { Writable } = require('stream');
const { createLogger, resolveLevel, maskEmail, maskPhone, errorFields } = require('../src/utils/logger');
const { runWithRequest } = require('../src/utils/requestContext');

// Logger ghi vào bộ nhớ để đọc lại từng dòng JSON.
const capture = (env = { LOG_LEVEL: 'debug' }) => {
  const lines = [];
  const stream = new Writable({ write(chunk, _enc, cb) { lines.push(...chunk.toString().split('\n').filter(Boolean).map((l) => JSON.parse(l))); cb(); } });
  return { logger: createLogger(env, stream), lines };
};

describe('logger: định dạng', () => {
  test('mỗi dòng là JSON có level (chữ), time ISO, msg, service', () => {
    const { logger, lines } = capture();
    logger.info({ job: 'x' }, 'xong');
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ level: 'info', msg: 'xong', job: 'x', service: 'badminton-backend' });
    expect(lines[0].time).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  test('requestId tự gắn vào log trong một request, không có ngoài request', () => {
    const { logger, lines } = capture();
    logger.info('ngoài');
    runWithRequest({ requestId: 'req-123', ip: '1.1.1.1', get: () => 'ua' }, () => logger.info('trong'));
    expect(lines[0].requestId).toBeUndefined();
    expect(lines[1].requestId).toBe('req-123');
  });

  test('mức mặc định: info; silent khi NODE_ENV=test; LOG_LEVEL thắng', () => {
    expect(resolveLevel({})).toBe('info');
    expect(resolveLevel({ NODE_ENV: 'test' })).toBe('silent');
    expect(resolveLevel({ NODE_ENV: 'test', LOG_LEVEL: 'warn' })).toBe('warn');
    const { logger, lines } = capture({ LOG_LEVEL: 'warn' });
    logger.info('bị lọc');
    logger.warn('còn');
    expect(lines.map((l) => l.msg)).toEqual(['còn']);
  });
});

describe('logger: che bí mật', () => {
  test('mật khẩu, token, header authorization bị che ở gốc và khi lồng', () => {
    const { logger, lines } = capture();
    logger.info({ password: 'p1', accessToken: 'a1', body: { password: 'p2', refreshToken: 'r2' }, headers: { authorization: 'Bearer zzz', cookie: 'c=1' }, req: { body: { newPassword: 'n3' } } }, 'x');
    const text = JSON.stringify(lines[0]);
    for (const secret of ['p1', 'a1', 'p2', 'r2', 'Bearer zzz', 'c=1', 'n3']) expect(text).not.toContain(`"${secret}"`);
    expect(lines[0].password).toBe('[ẩn]');
    expect(lines[0].body.password).toBe('[ẩn]');
    expect(lines[0].headers.authorization).toBe('[ẩn]');
    expect(lines[0].req.body.newPassword).toBe('[ẩn]');
  });

  test('trường bình thường không bị che', () => {
    const { logger, lines } = capture();
    logger.info({ orderId: 7, userId: 3 }, 'x');
    expect(lines[0]).toMatchObject({ orderId: 7, userId: 3 });
  });
});

describe('maskEmail / maskPhone / errorFields', () => {
  test('maskEmail giữ chữ đầu + tên miền; sai dạng → [email?]', () => {
    expect(maskEmail('nam.nguyen@gmail.com')).toBe('n***@gmail.com');
    expect(maskEmail('khong-phai-email')).toBe('[email?]');
    expect(maskEmail(undefined)).toBe('[email?]');
  });

  test('maskPhone giữ 3 số đầu + 4 số cuối; quá ngắn → [sdt?]', () => {
    expect(maskPhone('0903333333')).toBe('090***3333');
    expect(maskPhone('+84 903 333 333')).toBe('849***3333');
    expect(maskPhone('123')).toBe('[sdt?]');
  });

  test('errorFields không mang theo instance/SQL của lỗi Sequelize', () => {
    const err = Object.assign(new Error('Validation error'), {
      name: 'SequelizeValidationError',
      errors: [{ path: 'email', message: 'sai', instance: { passwordHash: '$2b$10$SECRETHASH', refreshToken: 'tok' } }],
      parent: { code: 'ER_DUP_ENTRY', sql: 'INSERT INTO users (email) VALUES (\'nam@x.com\')' },
      sql: 'INSERT ...'
    });
    const fields = errorFields(err);
    expect(fields).toMatchObject({ errName: 'SequelizeValidationError', errMessage: 'Validation error', dbCode: 'ER_DUP_ENTRY' });
    const text = JSON.stringify(fields);
    expect(text).not.toContain('SECRETHASH');
    expect(text).not.toContain('refreshToken');
    expect(text).not.toContain('INSERT');
    expect(text).not.toContain('nam@x.com');
  });

  test('errorFields chịu được giá trị không phải Error', () => {
    expect(errorFields('chuỗi lỗi')).toMatchObject({ errName: 'Error', errMessage: 'chuỗi lỗi' });
    expect(errorFields(undefined).errMessage).toBe('undefined');
  });
});
