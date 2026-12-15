import React, { useState, useEffect, useRef } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import "./HomePage.css";
import { publicService } from "../../services/apiServices";
import CourtFloorPlan from "../../components/CourtFloorPlan";
import SiteHeader from '../../components/site/SiteHeader';
import SiteFooter from '../../components/site/SiteFooter';
import BookingCta, { lowestOffpeakPrice } from "./BookingCta";

import { formatMoney as formatVnd } from '../../utils/displayLabels';
import { Bone, SkeletonRegion } from '../../components/skeleton/Skeleton';
// Chi nhánh khách đã chọn ở trang chủ — riêng biệt với "admin_selected_branch_id"
// (BranchContext.jsx) vì đó là bộ chuyển chi nhánh của nhân viên, khác đối tượng.
// Trang Đặt sân (/dat-san) dùng cùng khoá này: chọn chi nhánh ở đây rồi bấm Đặt sân là sang đúng chi nhánh đó.
const CUSTOMER_BRANCH_KEY = "customer_selected_branch_id";

// Dùng khi chưa tải xong `/public/courts`. Trùng mặc định của backend (operating_hours).
const FALLBACK_HOURS = { open: "05:00", close: "23:00" };

// Tiền một kiểu `60.000đ` dùng chung (kế hoạch 80).

// Nội dung trang chủ (kế hoạch 79): chỉ nói điều hệ thống làm thật, mỗi thẻ một câu riêng.
export const FACILITIES = [
  ["Đặt sân trực tuyến", "Xem giờ trống của từng sân và giữ chỗ trước tối đa 14 ngày, mỗi lượt tối đa 3 giờ."],
  ["Nhắc lịch đặt", "Lịch được xác nhận, đổi giờ hay huỷ đều có thông báo trong tài khoản của bạn."],
  ["Thuê đồ tại quầy", "Quên vợt cũng không sao: thuê vợt, mua cầu và nước uống ngay tại quầy."],
  ["Giải đấu & giao lưu", "Theo dõi giải, đăng ký thi đấu và các buổi giao lưu của sân ở mục Thi đấu."],
];

export const SERVICES = [
  ["Thuê vợt", "Vợt cho thuê theo buổi, nhận và trả tại quầy."],
  ["Cầu lông", "Mua cầu theo quả, tính chung vào hoá đơn sân."],
  ["Nước uống", "Nước suối gọi tại quầy trong lúc chơi, tính chung vào hoá đơn sân."],
];

/** Dòng thông tin đầu trang: số sân nhận đặt + giờ mở cửa, từ dữ liệu thật. Chưa có sân thì không hiện. */
export function heroFacts(courts, hours) {
  const open = (courts || []).filter((c) => c.bookable).length;
  if (!open) return null;
  return `${open} sân nhận đặt · mở cửa ${hours.open}–${hours.close} hằng ngày`;
}

const pad2 = (h) => `${String(h).padStart(2, "0")}:00`;

/** Các ô bảng giá: giờ thường, giờ cao điểm, và sân VIP nếu chi nhánh có. Không có số thì ghi "—", không bịa. */
export function pricingRows(courts, peakHours) {
  const list = courts || [];
  const standard = list.find((c) => !/vip/i.test(c.name)) || list[0];
  const vip = list.find((c) => /vip/i.test(c.name));
  const window = `${pad2(peakHours.peakStartHour)}–${pad2(peakHours.peakEndHour)}`;
  const rows = [
    ["Giờ thường", standard ? formatVnd(standard.offpeakPricePerHour) : "—", `Ngoài khung ${window}`],
    ["Giờ cao điểm", standard ? formatVnd(standard.peakPricePerHour) : "—", `${window} hằng ngày`],
  ];
  if (vip) rows.push([vip.name, formatVnd(vip.peakPricePerHour), `Giờ cao điểm · giờ thường ${formatVnd(vip.offpeakPricePerHour)}`]);
  return rows;
}

/** Hỏi đáp: chỉ những gì hệ thống làm thật (giới hạn đặt khớp backend: 14 ngày, 3 giờ, huỷ khi còn chờ/đã xác nhận). */
export function faq(hours) {
  return [
    ["Đặt trước được bao lâu?", `Bạn đặt được từ hôm nay tới 13 ngày sau, mỗi lượt tối đa 3 giờ, trong giờ mở cửa ${hours.open}–${hours.close}.`],
    ["Có phải trả tiền khi đặt không?", "Không. Đặt sân trên web chỉ giữ chỗ; bạn thanh toán tại quầy sau khi chơi."],
    ["Huỷ lịch thế nào?", "Vào \"Lịch đặt của tôi\" và bấm huỷ khi lịch còn ở trạng thái chờ xác nhận hoặc đã xác nhận."],
    ["Vì sao phải đăng nhập?", "Để sân biết ai đã giữ chỗ, gửi thông báo khi lịch được xác nhận hay thay đổi, và để bạn tự xem hoặc huỷ lịch của mình."],
    ["Có thuê vợt, mua cầu không?", "Có, tại quầy. Tiền thuê và tiền cầu được cộng vào hoá đơn sân khi bạn thanh toán."],
  ];
}

/**
 * Trang chủ chỉ GIỚI THIỆU: mọi nút "đặt sân" đều dẫn tới /dat-san (kế hoạch 30).
 * Việc chọn ngày/giờ/sân, hỏi chỗ trống và tạo booking nằm ở một nơi duy nhất là
 * trang Đặt sân, nên ở đây không còn form, hộp xác nhận hay lưới giờ riêng.
 */
export default function HomePage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [courts, setCourts] = useState([]);
  const [layout, setLayout] = useState(null);
  const [branches, setBranches] = useState([]);
  const [selectedBranchId, setSelectedBranchId] = useState(
    () => localStorage.getItem(CUSTOMER_BRANCH_KEY) || "",
  );
  const [peakHours, setPeakHours] = useState({ peakStartHour: 17, peakEndHour: 22 });
  const [operatingHours, setOperatingHours] = useState(FALLBACK_HOURS);
  const [catalogError, setCatalogError] = useState(null);
  const currentBranch = branches.find((b) => String(b.id) === String(selectedBranchId));
  const facts = heroFacts(courts, operatingHours);
  const pricing = pricingRows(courts, peakHours);

  // Danh sách chi nhánh cho bộ chọn — chỉ tải 1 lần, độc lập với chi nhánh
  // đang xem.
  useEffect(() => {
    publicService
      .getBranches()
      .then((res) => setBranches(res.data?.data || []))
      .catch(() => {});
  }, []);

  // Danh mục sân, bảng giá và sơ đồ mặt bằng — tải lại mỗi khi khách đổi chi
  // nhánh. Không cứng branchId trong code: đổi giá/sân ở màn Cài đặt hay đổi
  // chi nhánh ở đây đều phải phản ánh đúng ngay, tránh khách xem nhầm sân của
  // chi nhánh khác.
  useEffect(() => {
    let cancelled = false;
    publicService
      .getCourts(selectedBranchId ? { branchId: selectedBranchId } : undefined)
      .then((res) => {
        if (cancelled) return;
        const data = res.data?.data;
        setCourts(data?.courts || []);
        setLayout(null);
        setCatalogError(null);
        if (data?.peakHours) setPeakHours(data.peakHours);
        if (data?.operatingHours?.open && data?.operatingHours?.close) {
          setOperatingHours(data.operatingHours);
        }
        // Chưa chọn chi nhánh nào (lần đầu vào trang) thì server tự chọn hộ —
        // đồng bộ ngược lại state/localStorage để bộ chọn hiện đúng chi nhánh
        // đang xem, không để trống gây hiểu nhầm.
        const branchId = data?.branch?.id;
        if (branchId) {
          if (String(branchId) !== selectedBranchId) {
            setSelectedBranchId(String(branchId));
          }
          localStorage.setItem(CUSTOMER_BRANCH_KEY, String(branchId));
          // Sơ đồ mặt bằng là file tĩnh riêng theo chi nhánh — chưa chắc chi
          // nhánh nào cũng có, nên lỗi/404 chỉ bỏ qua (getBranchLayout tự trả
          // null), không chặn phần còn lại của trang chủ.
          publicService
            .getBranchLayout(branchId)
            .then((l) => {
              if (!cancelled) setLayout(l);
            })
            .catch(() => {});
        }
      })
      .catch(() => {
        if (!cancelled) setCatalogError("Chưa tải được danh sách sân. Vui lòng thử lại sau.");
      });
    return () => {
      cancelled = true;
    };
  }, [selectedBranchId]);

  // Cuộn mượt tới một mốc, chừa đúng chiều cao header đang cố định (đo thật, trước đây gõ cứng 24 px).
  const scrollToSection = (id) => {
    const el = document.getElementById(id);
    if (!el) return;
    const header = document.querySelector("[data-site-header]");
    const offset = (header ? header.getBoundingClientRect().height : 0) + 8;
    const top = el.getBoundingClientRect().top + window.scrollY - offset;
    window.scrollTo({ top, behavior: "smooth" });
  };

  // Đi từ trang khác tới /#mốc (menu của header chung): cuộn tới mốc sau khi trang đã dựng; bấm lại cùng mốc cũng cuộn lại.
  // Các khối phía trên mốc còn tải dữ liệu (sân, sơ đồ) nên chiều cao đổi sau đó: cuộn lại khi dữ liệu về, cho tới khi người
  // dùng tự cuộn (bánh xe, chạm, phím) hoặc quá 4 giây.
  const pendingAnchor = useRef(null);
  useEffect(() => {
    if (!location.hash) { pendingAnchor.current = null; return undefined; }
    const id = decodeURIComponent(location.hash.slice(1));
    pendingAnchor.current = id;
    const timer = setTimeout(() => scrollToSection(id), 80);
    const stop = () => { pendingAnchor.current = null; };
    const expire = setTimeout(stop, 4000);
    window.addEventListener("wheel", stop, { passive: true, once: true });
    window.addEventListener("touchstart", stop, { passive: true, once: true });
    window.addEventListener("keydown", stop, { once: true });
    return () => {
      clearTimeout(timer);
      clearTimeout(expire);
      window.removeEventListener("wheel", stop);
      window.removeEventListener("touchstart", stop);
      window.removeEventListener("keydown", stop);
    };
     
  }, [location.key, location.hash]);
  useEffect(() => {
    if (pendingAnchor.current) scrollToSection(pendingAnchor.current);
     
  }, [courts, layout, branches, peakHours]);

  return (
    <div className="kinetic-surface nike-grid-bg">
      {/* Header chung (kế hoạch 28): trong suốt đè lên ảnh, thành kính mờ khi cuộn; Trang chủ luôn tối nên tone="dark". */}
      <SiteHeader tone="dark" overlay />

      <main id="noi-dung" tabIndex={-1} className="outline-none">

      {/* HERO SECTION (~100vh) */}
      <section className="relative min-h-screen pt-36 pb-24 flex items-center justify-center overflow-hidden">
        <div className="absolute inset-0 z-0 opacity-40">
          <img
            src="/assets/images/hero_bg.jpg"
            alt=""
            className="w-full h-full object-cover scale-105"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#030508]/40 via-[#030508]/80 to-[#030508]"></div>
        </div>

        {/* 3D Visual Graphic */}
        <img
          src="/assets/images/shuttlecock_3d.jpg"
          alt=""
          className="absolute right-6 top-1/4 w-80 h-80 object-contain pointer-events-none z-10 hidden lg:block floating-hero-visual filter drop-shadow-[0_25px_60px_rgba(0,255,102,0.4)]"
        />

        <div className="max-w-7xl mx-auto px-6 relative z-20 w-full">
          <div className="grid lg:grid-cols-12 gap-12 items-center">
            {/* Bên trái: lời giới thiệu. Chỉ nói điều hệ thống làm thật (kế hoạch 79): số sân, giờ mở cửa lấy từ /public/courts. */}
            <div className="lg:col-span-7">
              {facts && (
                <div className="live-ticker mb-6">
                  <span className="live-ticker-dot"></span>
                  {facts}
                </div>
              )}

              <h1 className="font-kinetic text-5xl sm:text-8xl font-black text-white leading-none mb-6 uppercase tracking-tighter">
                CHƠI CẦU LÔNG <br />
                <span className="text-gradient-nike">ĐẶT SÂN TRONG MỘT PHÚT</span>
              </h1>

              <p className="text-lg sm:text-xl text-slate-300 mb-10 max-w-2xl font-medium leading-relaxed">
                Xem sân nào còn trống theo từng giờ, chọn khung giờ và giữ chỗ ngay trên điện thoại.
                Thuê vợt, mua cầu và thanh toán tại quầy khi tới chơi.
              </p>

              <div className="flex flex-wrap items-center gap-5">
                <Link to="/dat-san" className="btn-nike-bolt border-0 cursor-pointer">
                  ĐẶT SÂN NGAY
                  <svg
                    className="w-5 h-5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="3"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <path d="M14 5l7 7m0 0l-7 7m7-7H3"></path>
                  </svg>
                </Link>
                <button
                  type="button"
                  onClick={() => scrollToSection("courts")}
                  className="btn-nike-dark border-0 cursor-pointer"
                >
                  XEM CÁC SÂN
                </button>
              </div>
            </div>

            {/* Bên phải: thẻ dẫn sang trang Đặt sân (thay cho form đặt nhanh cũ) */}
            <div className="lg:col-span-5" id="booking-cta">
              <BookingCta
                operatingHours={operatingHours}
                fromPrice={lowestOffpeakPrice(courts)}
                error={catalogError}
              />
            </div>
          </div>
        </div>
      </section>

      {/* SÂN CỦA CHI NHÁNH */}
      <section className="py-32 relative z-10" id="courts">
        <div className="max-w-7xl mx-auto px-6">
          <div className="text-center max-w-3xl mx-auto mb-20">
            <div className="live-ticker mb-4">SÂN</div>
            <h2 className="font-kinetic text-5xl sm:text-6xl font-black text-white uppercase tracking-tighter">
              CÁC SÂN{" "}
              <span className="text-gradient-nike">ĐANG NHẬN ĐẶT</span>
            </h2>
            <p className="text-slate-400 text-lg mt-4 font-medium">
              Giá dưới đây là giá đang áp dụng của từng sân. Bấm vào một sân để xem giờ còn trống.
            </p>
          </div>

          {branches.length > 0 && (
            <div className="nike-card-static flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 px-6 py-4 mb-8 border-emerald-500/20">
              <div className="flex items-center gap-2 font-kinetic text-sm font-bold text-white">
                <span aria-hidden="true">📍</span>
                <span>
                  Đang xem: <span className="text-emerald-400">{currentBranch?.name || "…"}</span>
                  {currentBranch?.address && (
                    <span className="text-slate-400 font-medium"> — {currentBranch.address}</span>
                  )}
                </span>
              </div>
              {branches.length > 1 && (
                <div className="flex items-center gap-3">
                  <label
                    htmlFor="branch-select"
                    className="font-kinetic text-xs font-black text-slate-400 uppercase tracking-widest whitespace-nowrap"
                  >
                    Đổi chi nhánh
                  </label>
                  <select
                    id="branch-select"
                    value={selectedBranchId}
                    onChange={(e) => setSelectedBranchId(e.target.value)}
                    className="booking-input"
                    style={{ width: "auto" }}
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}

          {layout ? (
            <CourtFloorPlan layout={layout} courts={courts} onSelectCourt={() => navigate("/dat-san")} />
          ) : courts.length > 0 ? (
            // Không có sơ đồ mặt bằng: một thẻ cho mỗi sân THẬT của chi nhánh (trước đây là 3 thẻ dựng sẵn với mô tả bịa).
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-8">
              {courts.map((court, i) => (
                <div key={court.id ?? court.name} className="nike-card group">
                  <div className="relative h-56 overflow-hidden">
                    <img
                      src={i % 2 ? "/assets/images/court_2.jpg" : "/assets/images/court_1.jpg"}
                      alt=""
                      className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700"
                    />
                    <span
                      className={`absolute top-4 left-4 font-kinetic font-black text-xs px-3.5 py-1.5 rounded-full uppercase tracking-widest ${
                        court.bookable ? "bg-emerald-400 text-slate-950" : "bg-amber-400 text-slate-950"
                      }`}
                    >
                      {court.bookable ? "Nhận đặt" : "Bảo trì"}
                    </span>
                  </div>
                  <div className="p-8">
                    <h3 className="font-kinetic text-2xl font-black text-white uppercase mb-3">{court.name}</h3>
                    <p className="text-slate-300 text-sm font-medium">
                      Giờ thường <strong className="text-white">{formatVnd(court.offpeakPricePerHour)}/giờ</strong>
                      {" · "}
                      Cao điểm <strong className="text-white">{formatVnd(court.peakPricePerHour)}/giờ</strong>
                    </p>
                    {court.note && <p className="text-amber-300 text-sm mt-2">{court.note}</p>}
                    {court.bookable && (
                      <Link to="/dat-san" className="w-full btn-nike-dark justify-center text-xs py-4 mt-6">
                        XEM GIỜ TRỐNG
                      </Link>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            catalogError ? (
              <p className="text-center text-slate-400">{catalogError}</p>
            ) : (
              <SkeletonRegion label="Đang tải danh sách sân…" className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
                {[0, 1, 2].map((i) => <Bone key={i} tone="dark" className="h-96 rounded-[28px]" />)}
              </SkeletonRegion>
            )
          )}
        </div>
      </section>

      <section className="py-32 relative z-10" id="facilities">
        <div className="max-w-7xl mx-auto px-6">
          <div className="text-center max-w-3xl mx-auto mb-12">
            <div className="live-ticker mb-4">TIỆN ÍCH</div>
            <h2 className="font-kinetic text-5xl font-black text-white uppercase">
              MỌI THỨ CHO{" "}
              <span className="text-gradient-nike">MỘT BUỔI CHƠI</span>
            </h2>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {FACILITIES.map(([title, text]) => (
              <div key={title} className="nike-card p-6">
                <h3 className="font-kinetic text-xl font-black text-white uppercase">{title}</h3>
                <p className="text-slate-400 text-sm mt-3">{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="py-32 bg-slate-950/80 relative z-10" id="pricing">
        <div className="max-w-5xl mx-auto px-6">
          <div className="text-center mb-12">
            <div className="live-ticker mb-4">BẢNG GIÁ</div>
            <h2 className="font-kinetic text-5xl font-black text-white uppercase">
              GIÁ SÂN <span className="text-gradient-nike">THEO GIỜ</span>
            </h2>
          </div>
          <div className={`grid gap-6 ${pricing.length === 3 ? "md:grid-cols-3" : "md:grid-cols-2"}`}>
            {/* Bảng giá phải là giá đang áp dụng thật. Đây là chỗ khách nhìn để
                quyết định, treo nhầm một con số là mất lòng tin ngay ở bước đầu. */}
            {pricing.map(([title, price, detail]) => (
              <div key={title} className="nike-card p-8 text-center">
                <h3 className="font-kinetic text-2xl font-black text-white uppercase">
                  {title}
                </h3>
                <p className="font-kinetic text-4xl font-black text-emerald-400 my-5">
                  {price}
                  <span className="text-sm text-slate-400">/giờ</span>
                </p>
                <p className="text-slate-400">{detail}</p>
                <Link to="/dat-san" className="btn-nike-dark justify-center text-xs py-3 mt-7 border-0 cursor-pointer w-full">
                  ĐẶT SÂN
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="py-32 relative z-10" id="services">
        <div className="max-w-7xl mx-auto px-6">
          <div className="text-center mb-12">
            <div className="live-ticker mb-4">TẠI QUẦY</div>
            <h2 className="font-kinetic text-5xl font-black text-white uppercase">
              VỢT, CẦU <span className="text-gradient-nike">& NƯỚC UỐNG</span>
            </h2>
          </div>
          <div className="grid md:grid-cols-3 gap-6">
            {SERVICES.map(([title, description]) => (
              <div key={title} className="nike-card p-7">
                <h3 className="font-kinetic text-2xl font-black text-white uppercase">
                  {title}
                </h3>
                <p className="text-slate-400 mt-3">{description}</p>
              </div>
            ))}
          </div>

          <div className="nike-card mt-6 flex flex-col items-center justify-between gap-5 p-8 md:flex-row md:text-left text-center">
            <div>
              <h3 className="font-kinetic text-2xl font-black text-white uppercase">
                Cửa hàng phụ kiện & trang phục
              </h3>
              <p className="text-slate-400 mt-2">
                Vợt, áo, quần, túi và phụ kiện bán tại quầy — xem giá và size, màu còn hàng trước khi tới.
              </p>
            </div>
            <Link to="/shop" className="btn-nike-bolt text-xs shrink-0">
              Xem cửa hàng
            </Link>
          </div>
        </div>
      </section>

      <section className="py-32 bg-slate-950/80 relative z-10" id="faq">
        <div className="max-w-3xl mx-auto px-6">
          <div className="text-center mb-12">
            <div className="live-ticker mb-4">HỎI ĐÁP</div>
            <h2 className="font-kinetic text-5xl font-black text-white uppercase">
              CÂU HỎI{" "}
              <span className="text-gradient-nike">THƯỜNG GẶP</span>
            </h2>
          </div>
          {faq(operatingHours).map(([question, answer]) => (
            <details key={question} className="nike-card p-6 mb-4">
              <summary className="font-kinetic font-black text-white cursor-pointer">
                {question}
              </summary>
              <p className="text-slate-400 mt-4">{answer}</p>
            </details>
          ))}
        </div>
      </section>

      {/* Chân trang chung (kế hoạch 31); Trang chủ luôn tối nên tone="dark". */}
      </main>

      <SiteFooter tone="dark" />
    </div>
  );
}
