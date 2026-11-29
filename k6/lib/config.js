import http from 'k6/http';
import { check } from 'k6';

// Cấu hình dùng chung cho mọi kịch bản k6. Mọi giá trị đều override được bằng
// --env để chạy trên staging mà không phải sửa file:
//   k6 run --env BASE_URL=https://staging.example.com/api/v1 k6/load_test.js
export const BASE_URL = __ENV.BASE_URL || 'http://localhost:5000/api/v1';
export const BRANCH_ID = __ENV.BRANCH_ID || '1';
export const IDENTIFIER = __ENV.IDENTIFIER || '0901111111';
export const PASSWORD = __ENV.PASSWORD || 'Admin@123';

// Tài khoản KHÁCH cho các luồng cần vai `customer` (GET /notifications). Mặc định là khách seed
// (`0903333333` / `Customer@123`, 20260723000001-seed-initial-data.js) — cùng kiểu với Admin@123 ở trên.
export const CUSTOMER_IDENTIFIER = __ENV.CUSTOMER_IDENTIFIER || '0903333333';
export const CUSTOMER_PASSWORD = __ENV.CUSTOMER_PASSWORD || 'Customer@123';

// Múi giờ của chi nhánh so với UTC (giờ). Lưới ngày của /dat-san tính "hôm nay" theo múi giờ CHI NHÁNH
// (Asia/Ho_Chi_Minh = +7), không phải giờ máy chủ hay UTC.
export const BRANCH_TZ_OFFSET_HOURS = Number(__ENV.BRANCH_TZ_OFFSET_HOURS || 7);

// Dữ liệu tham chiếu cho các kịch bản chỉ-đọc. Mặc định khớp seeder
// (`20260723000001-seed-initial-data.js` + `20260815200002-seed-branch-courts.js`).
export const COURT_IDS = (__ENV.COURT_IDS || '1,2,3,4').split(',').map((s) => s.trim());

/**
 * Đăng nhập MỘT LẦN duy nhất, gọi trong setup() của từng kịch bản.
 *
 * QUAN TRỌNG: `/auth/login` bị chặn 10 request / 15 phút / IP
 * (`backend/src/routes/authRoutes.js`). Nếu để mỗi VU tự đăng nhập thì từ VU
 * thứ 11 trở đi sẽ ăn 429 và toàn bộ số liệu load test thành rác. Vì vậy token
 * phải lấy ở setup() rồi truyền xuống cho mọi VU dùng chung.
 *
 * Hệ quả: access token sống 15 phút, nên mọi kịch bản phải kết thúc dưới ~10
 * phút, không kịch bản nào cần xử lý refresh token giữa chừng.
 */
export function loginAs(identifier, password) {
  const res = http.post(
    `${BASE_URL}/auth/login`,
    JSON.stringify({ identifier, password }),
    { headers: { 'Content-Type': 'application/json' }, tags: { name: 'POST /auth/login' } }
  );

  if (res.status === 429) {
    throw new Error(
      'Đăng nhập bị rate-limit (429). Giới hạn là 10 lần/15 phút/IP — đợi hết cửa sổ ' +
      'hoặc khởi động lại backend (limiter lưu trong RAM nên restart là reset).'
    );
  }
  if (res.status !== 200) {
    throw new Error(`Đăng nhập thất bại (HTTP ${res.status}): ${res.body}`);
  }

  const token = res.json('data.accessToken');
  if (!token) throw new Error(`Không đọc được accessToken từ phản hồi: ${res.body}`);
  return token;
}

/** Đăng nhập bằng tài khoản quản trị mặc định. Mỗi lần gọi là một lần trừ vào hạn 10/15 phút/IP. */
export function login() {
  return loginAs(IDENTIFIER, PASSWORD);
}

/** Header cho request cần đăng nhập — luôn kèm X-Branch-Id vì admin xem theo chi nhánh. */
export function authHeaders(token, branchId = BRANCH_ID) {
  return {
    Authorization: `Bearer ${token}`,
    'X-Branch-Id': String(branchId),
    'Content-Type': 'application/json'
  };
}

/**
 * Header cho request của KHÁCH. Cố tình KHÔNG có X-Branch-Id: chỉ vai nhân viên được gửi header đó,
 * token khách mà kèm nó là 403 (branchContextMiddleware).
 */
export function customerHeaders(token) {
  return { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
}

/** Header cho nhóm /public — nhóm route duy nhất không qua authMiddleware. */
export const PUBLIC_HEADERS = { 'Content-Type': 'application/json' };

/**
 * Kiểm tra 1 phản hồi: vừa đúng HTTP 200, vừa đúng envelope `{success:true}`
 * mà toàn bộ controller của dự án trả về. Chỉ check status là chưa đủ — API
 * này vẫn trả 200 kèm success:false ở vài nhánh lỗi mềm.
 */
export function checkOk(res, name) {
  return check(res, {
    [`${name} → 200`]: (r) => r.status === 200,
    [`${name} → success:true`]: (r) => {
      try {
        return r.json('success') === true;
      } catch (_) {
        return false;
      }
    }
  });
}

/** Ngày dạng YYYY-MM-DD, lệch `offsetDays` so với hôm nay. */
export function isoDate(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

/**
 * Ngày YYYY-MM-DD theo lịch của CHI NHÁNH, lệch `offsetDays` so với hôm nay ở đó.
 * `isoDate()` ở trên lấy ngày UTC — trước 07:00 giờ Việt Nam nó trả "hôm qua", và
 * GET /public/availability/day trả 400 "Ngày này đã qua". Lưới ngày chỉ nhận hôm nay … hôm nay + 13.
 */
export function branchDate(offsetDays = 0) {
  const shifted = new Date(Date.now() + BRANCH_TZ_OFFSET_HOURS * 3600 * 1000);
  shifted.setUTCDate(shifted.getUTCDate() + offsetDays);
  return shifted.toISOString().slice(0, 10);
}

/** URL lưới ngày của trang Đặt sân. */
export function dayGridUrl(offsetDays = 0, branchId = BRANCH_ID) {
  return `${BASE_URL}/public/availability/day?branchId=${branchId}&date=${branchDate(offsetDays)}`;
}

const DAY_STATES = ['free', 'booked', 'passed', 'maintenance'];

/**
 * Kiểm một phản hồi của lưới ngày: 200, `no-store` (số liệu sống, không được đệm), và đúng hình —
 * có sân, mỗi sân có ô, mỗi ô mang một trong 4 trạng thái. Không soi PII ở đây (tốn CPU của k6);
 * việc đó đã có test riêng ở phía backend.
 */
export function checkDayGrid(res) {
  return check(res, {
    'public/availability/day → 200': (r) => r.status === 200,
    'public/availability/day → no-store': (r) => String(r.headers['Cache-Control'] || '').indexOf('no-store') !== -1,
    'public/availability/day → sân và ô hợp lệ': (r) => {
      try {
        const courts = r.json('data.courts');
        return Array.isArray(courts) && courts.length > 0 && courts.every((c) => (
          Array.isArray(c.slots) && c.slots.length > 0 && c.slots.every((s) => DAY_STATES.indexOf(s.state) !== -1)
        ));
      } catch (_) {
        return false;
      }
    }
  });
}

/** Kiểm GET /notifications của khách: 200, success:true, có `items` (mảng) và `unreadCount` (số). */
export function checkNotifications(res) {
  return check(res, {
    'notifications → 200': (r) => r.status === 200,
    'notifications → success:true': (r) => {
      try { return r.json('success') === true; } catch (_) { return false; }
    },
    'notifications → items + unreadCount': (r) => {
      try { return Array.isArray(r.json('data.items')) && typeof r.json('data.unreadCount') === 'number'; } catch (_) { return false; }
    }
  });
}

/** Lấy ngẫu nhiên 1 phần tử — mô phỏng mỗi VU thao tác trên sân/khoảng thời gian khác nhau. */
export function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}
