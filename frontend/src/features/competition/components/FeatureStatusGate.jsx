import React from 'react';
import { useCompetition } from '../context/CompetitionContext';
import { gateView } from '../lib/featureStatus';
import { EmptyState, Spinner } from './ui';

// Một chỗ duy nhất quyết định khung trang thi đấu vẽ gì khi tính năng chưa sẵn sàng (kế hoạch 80 đợt 2): đang kiểm tra,
// không kết nối được (kèm "Thử lại"), hoặc server nói chưa bật. Dùng trong FeatureGate, PublicShell, CustomerShell.
export function FeatureStatusView({ view, onRetry, children }) {
  if (view === 'ready') return children;
  if (view === 'loading') return <Spinner label="Đang kiểm tra tính năng thi đấu…" />;
  if (view === 'unreachable') {
    return (
      <div role="alert" className="rounded-3xl border border-dashed border-amber-400/60 p-10 text-center text-sm text-slate-600 dark:border-amber-500/40 dark:text-slate-300">
        <p className="mb-1 font-bold text-slate-800 dark:text-slate-100">Không kết nối được máy chủ</p>
        <p>Chưa tải được phần thi đấu. Kiểm tra kết nối mạng rồi thử lại.</p>
        <button
          type="button"
          onClick={onRetry}
          className="mt-5 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-emerald-500 px-5 text-sm font-bold text-slate-950 hover:bg-emerald-400"
        >
          Thử lại
        </button>
      </div>
    );
  }
  return (
    <EmptyState title="Tính năng thi đấu chưa được bật">
      Hệ thống chưa cấu hình dịch vụ thi đấu. Các phần khác của app vẫn dùng bình thường.
    </EmptyState>
  );
}

export default function FeatureStatusGate({ children }) {
  const status = useCompetition();
  return <FeatureStatusView view={gateView(status)} onRetry={status.refresh}>{children}</FeatureStatusView>;
}
