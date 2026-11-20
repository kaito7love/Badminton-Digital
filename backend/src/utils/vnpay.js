const crypto = require('crypto');

// VNPay (cổng thanh toán, kiểu API 2.1.0) — phần THUẦN: dựng URL thanh toán, kiểm chữ ký phản hồi, đọc mã trả về.
// Không đọc DB/env ở đây (cấu hình truyền vào), để test bằng vector tự tính.
//
// Chữ ký = HMAC-SHA512(hashSecret, chuỗi "k1=v1&k2=v2…"), khoá sắp theo thứ tự chữ cái, giá trị mã hoá URL
// (khoảng trắng thành "+"), bỏ các tham số rỗng, bỏ vnp_SecureHash / vnp_SecureHashType khi tính.

const VNPAY_VERSION = '2.1.0';
const VNPAY_TZ_OFFSET_MS = 7 * 3600 * 1000; // VNPay luôn dùng giờ Việt Nam (GMT+7) cho vnp_CreateDate / vnp_ExpireDate

const encodeValue = (value) => encodeURIComponent(String(value)).replace(/%20/g, '+');

/** Chuỗi đã sắp xếp + mã hoá dùng cho cả ký lẫn dựng query. Bỏ giá trị rỗng/undefined. */
const canonicalQuery = (params) => Object.keys(params)
  .filter((key) => key !== 'vnp_SecureHash' && key !== 'vnp_SecureHashType')
  .filter((key) => params[key] !== undefined && params[key] !== null && params[key] !== '')
  .sort()
  .map((key) => `${encodeValue(key)}=${encodeValue(params[key])}`)
  .join('&');

const sign = (params, hashSecret) => crypto.createHmac('sha512', hashSecret).update(Buffer.from(canonicalQuery(params), 'utf8')).digest('hex');

/** Mốc thời gian dạng yyyyMMddHHmmss theo giờ GMT+7. */
const formatVnpayDate = (date) => {
  const shifted = new Date(date.getTime() + VNPAY_TZ_OFFSET_MS);
  const pad = (n) => String(n).padStart(2, '0');
  return `${shifted.getUTCFullYear()}${pad(shifted.getUTCMonth() + 1)}${pad(shifted.getUTCDate())}${pad(shifted.getUTCHours())}${pad(shifted.getUTCMinutes())}${pad(shifted.getUTCSeconds())}`;
};

/**
 * Mã tham chiếu giao dịch gửi cho VNPay. VNPay không nhận hai lần thanh toán trùng `vnp_TxnRef`, mà khách được phép bấm
 * "Thanh toán lại" sau khi lỡ đóng cổng — nên mỗi lần thử một mã mới: `<số hoá đơn>-<mốc thời gian base36>`.
 */
const buildTxnRef = (invoiceNo, now = new Date()) => `${invoiceNo}-${now.getTime().toString(36).toUpperCase()}`;
const invoiceNoFromTxnRef = (txnRef) => {
  const text = String(txnRef || '');
  const cut = text.lastIndexOf('-');
  return cut > 0 ? text.slice(0, cut) : null;
};

/** URL đưa khách sang cổng VNPay. `amount` là VND nguyên (VNPay nhận ×100). */
const buildPaymentUrl = ({ config, txnRef, amount, orderInfo, ipAddr, now = new Date(), expireAt = null, locale = 'vn' }) => {
  const amountVnd = Math.round(Number(amount));
  if (!Number.isInteger(amountVnd) || amountVnd < 1) throw new Error('Số tiền thanh toán không hợp lệ');
  const params = {
    vnp_Version: VNPAY_VERSION,
    vnp_Command: 'pay',
    vnp_TmnCode: config.tmnCode,
    vnp_Amount: amountVnd * 100,
    vnp_CurrCode: 'VND',
    vnp_TxnRef: txnRef,
    vnp_OrderInfo: orderInfo,
    vnp_OrderType: 'other',
    vnp_Locale: locale,
    vnp_ReturnUrl: config.returnUrl,
    vnp_IpAddr: ipAddr || '127.0.0.1',
    vnp_CreateDate: formatVnpayDate(now)
  };
  if (expireAt) params.vnp_ExpireDate = formatVnpayDate(expireAt);
  const secureHash = sign(params, config.hashSecret);
  return `${config.url}?${canonicalQuery(params)}&vnp_SecureHash=${secureHash}`;
};

/** Chữ ký của phản hồi (return URL hoặc IPN) có đúng không. So sánh thời gian hằng số trên digest cùng độ dài. */
const verifySignature = (query, hashSecret) => {
  const provided = query && query.vnp_SecureHash;
  if (typeof provided !== 'string' || !/^[0-9a-fA-F]{128}$/.test(provided) || !hashSecret) return false;
  const expected = sign(query, hashSecret);
  return crypto.timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(provided.toLowerCase(), 'hex'));
};

/** Số tiền VND từ `vnp_Amount` (đã ×100). null nếu không phải số nguyên chia hết 100. */
const amountFromVnpay = (vnpAmount) => {
  if (!/^\d+$/.test(String(vnpAmount ?? ''))) return null;
  const raw = Number(vnpAmount);
  return Number.isSafeInteger(raw) && raw % 100 === 0 && raw >= 100 ? raw / 100 : null;
};

/** Giao dịch thành công thật khi CẢ hai mã đều là "00" (mã phản hồi và trạng thái giao dịch). */
const isSuccessful = (query) => query.vnp_ResponseCode === '00' && query.vnp_TransactionStatus === '00';

// Mã VNPay yêu cầu IPN trả về (JSON { RspCode, Message }).
const RSP = {
  OK: { RspCode: '00', Message: 'Confirm Success' },
  ORDER_NOT_FOUND: { RspCode: '01', Message: 'Order not found' },
  ALREADY_CONFIRMED: { RspCode: '02', Message: 'Order already confirmed' },
  INVALID_AMOUNT: { RspCode: '04', Message: 'Invalid amount' },
  INVALID_SIGNATURE: { RspCode: '97', Message: 'Invalid signature' },
  UNKNOWN: { RspCode: '99', Message: 'Unknown error' }
};

module.exports = { VNPAY_VERSION, canonicalQuery, sign, formatVnpayDate, buildTxnRef, invoiceNoFromTxnRef, buildPaymentUrl, verifySignature, amountFromVnpay, isSuccessful, RSP };
