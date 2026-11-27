// Kế hoạch 72: tạo chút hoạt động trên DB demo vừa seed để ảnh README có nội dung (seed không có lịch đặt hay sân
// đang chơi). Mọi thứ đi qua API của app bằng tài khoản nhân viên demo, như quầy vẫn làm, không ghi thẳng vào DB.
//
// Dùng: README_BASE_URL=http://127.0.0.1:5180 node scripts/readme-demo-data.js
// Chạy MỘT lần trên DB mới; chạy lại sẽ gặp lịch trùng (bỏ qua, không lỗi).
const BASE = process.env.README_BASE_URL || 'http://127.0.0.1:5180';
const STAFF = { identifier: 'employee@badminton.com', password: 'Employee@123' }; // chi nhánh chính (id 1)
const TZ = 'Asia/Ho_Chi_Minh';

const ip = `198.19.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250) + 1}`;

async function api(method, path, token, body) {
  const res = await fetch(`${BASE}/api/v1${path}`, {
    method,
    headers: {
      'content-type': 'application/json',
      'x-forwarded-for': ip,
      ...(token ? { authorization: `Bearer ${token}` } : {})
    },
    body: body ? JSON.stringify(body) : undefined
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json };
}

/** YYYY-MM-DD của "hôm nay + n ngày" theo giờ chi nhánh. */
function localDate(offsetDays) {
  const d = new Date(Date.now() + offsetDays * 86400000);
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(d);
}

async function main() {
  const login = await api('POST', '/auth/login', null, STAFF);
  if (login.status !== 200) throw new Error(`Đăng nhập nhân viên demo thất bại: ${login.status}`);
  const token = login.json.data.accessToken;

  const courts = (await api('GET', '/courts', token)).json.data;
  const ids = courts.map((c) => c.id).sort((a, b) => a - b);
  if (ids.length < 3) throw new Error('Chi nhánh chính cần ít nhất 3 sân');

  // Lịch cho ngày mai và ngày kia: rải giờ sáng và tối, có lịch đã xác nhận và lịch chờ xác nhận.
  const people = [
    ['Anh Minh', '0911000001'], ['Chị Lan', '0911000002'], ['Anh Tuấn', '0911000003'],
    ['Chị Hà', '0911000004'], ['Anh Khoa', '0911000005'], ['Chị Vy', '0911000006']
  ];
  const plan = [
    [1, 0, '06:00', '08:00', true], [1, 1, '17:00', '19:00', true], [1, 2, '18:00', '20:00', false],
    [1, 0, '19:00', '21:00', true], [1, 1, '20:00', '22:00', false], [1, 2, '07:00', '08:00', true],
    [1, 0, '12:00', '13:00', false], [2, 1, '18:00', '20:00', true], [2, 2, '06:00', '07:00', false]
  ];
  let made = 0;
  for (const [i, [day, courtIdx, startTime, endTime, confirm]] of plan.entries()) {
    const [customerName, customerPhone] = people[i % people.length];
    const res = await api('POST', '/bookings', token, {
      courtId: ids[courtIdx], bookingDate: localDate(day), startTime, endTime, customerName, customerPhone
    });
    if (res.status !== 201) { console.warn(`  bỏ qua lịch ${startTime}–${endTime}: ${res.status} ${res.json.message}`); continue; }
    made += 1;
    if (confirm) await api('PUT', `/bookings/${res.json.data.id}/confirm`, token);
  }
  console.log(`Lịch đặt: ${made}/${plan.length}`);

  // Hai sân đang chơi (khách vãng lai) và vài món thuê thêm, để màn hình sân và chốt hoá đơn có nội dung.
  const extras = (await api('GET', '/accessories', token)).json.data || [];
  for (const [courtIdx, guestName] of [[0, 'Nhóm anh Phúc'], [2, 'CLB Sáng Thứ Bảy']]) {
    const open = await api('POST', `/courts/${ids[courtIdx]}/open`, token, { guestName });
    if (open.status !== 201) { console.warn(`  không mở được sân ${ids[courtIdx]}: ${open.status} ${open.json.message}`); continue; }
    const sessionId = open.json.data.id ?? open.json.data.session?.id;
    for (const extra of extras.slice(0, 2)) {
      await api('POST', `/sessions/${sessionId}/extras`, token, { extraId: extra.id, quantity: 2 });
    }
  }
  console.log('Sân đang chơi: đã mở');
}

main().catch((err) => { console.error(err.message); process.exit(1); });
