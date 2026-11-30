import apiClient from '../../../services/apiClient';

// Trợ lý vận hành (kế hoạch 77): mọi lời gọi qua apiClient chung (token + X-Branch-Id của admin + tự refresh khi 401).
// Lượt chat có thể mất vài chục giây (model gọi công cụ nhiều lần) — timeout riêng 60 giây.

export const getAssistantStatus = () => apiClient.get('/assistant/status').then((r) => r.data.data);

export const sendAssistantMessage = ({ message, history }) =>
  apiClient.post('/assistant/chat', { message, history }, { timeout: 60000 }).then((r) => r.data.data);
