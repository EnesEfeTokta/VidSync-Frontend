import type { AIModelOption, ChatMessage, Participant, Room, ServerStats, User } from '../types';
import type { TranscriptSegment } from './roomService';

export const IS_MOCK_MODE = import.meta.env.VITE_USE_MOCK === 'true';

const MOCK_ROOMS_KEY = 'vidsync_mock_rooms';
const MOCK_USER_KEY = 'vidsync_mock_user';

export const DEFAULT_MOCK_USER: User = {
  id: 'user-1',
  firstName: 'Demo',
  middleName: '',
  lastName: 'User',
  email: 'demo@vidsync.app',
  profilePicture: '',
};

const INITIAL_ROOMS: Room[] = [
  {
    id: 'room-sprint-planning',
    name: 'Weekly Sprint Planning',
    createdAt: new Date(Date.now() - 86400000 * 2).toISOString(),
    isActive: true,
    summary: 'Discussed Q1 roadmap priorities, WebRTC latency improvements, and AI transcription rollout.',
  },
  {
    id: 'room-design-review',
    name: 'UI/UX Design Review',
    createdAt: new Date(Date.now() - 86400000).toISOString(),
    isActive: true,
    summary: null,
  },
  {
    id: 'room-ai-sync',
    name: 'AI Integration Sync',
    createdAt: new Date().toISOString(),
    isActive: true,
    summary: 'Reviewed real-time Turkish speech-to-text accuracy and summary email formatting.',
  },
];

export const MOCK_PARTICIPANTS: Participant[] = [
  { id: 'user-2', firstName: 'Ayşe' },
  { id: 'user-3', firstName: 'Mehmet' },
  { id: 'user-4', firstName: 'Can' },
];

export function getMockUser(): User {
  try {
    const saved = localStorage.getItem(MOCK_USER_KEY);
    if (saved) return JSON.parse(saved) as User;
  } catch {
    // ignore storage errors
  }
  return DEFAULT_MOCK_USER;
}

export function saveMockUser(user: User): void {
  localStorage.setItem(MOCK_USER_KEY, JSON.stringify(user));
}

export function getMockRooms(): Room[] {
  try {
    const saved = localStorage.getItem(MOCK_ROOMS_KEY);
    if (saved) return JSON.parse(saved) as Room[];
  } catch {
    // ignore storage errors
  }
  localStorage.setItem(MOCK_ROOMS_KEY, JSON.stringify(INITIAL_ROOMS));
  return INITIAL_ROOMS;
}

export function saveMockRooms(rooms: Room[]): void {
  localStorage.setItem(MOCK_ROOMS_KEY, JSON.stringify(rooms));
}

export function getMockMessages(roomId: string): ChatMessage[] {
  return [
    {
      id: 'msg-1',
      roomId,
      senderId: 'user-2',
      senderName: 'Ayşe',
      content: 'Merhaba! Toplantıya hoş geldiniz.',
      sentAt: new Date(Date.now() - 600000).toISOString(),
    },
    {
      id: 'msg-2',
      roomId,
      senderId: 'user-3',
      senderName: 'Mehmet',
      content: 'Ses ve görüntü gayet net geliyor.',
      sentAt: new Date(Date.now() - 300000).toISOString(),
    },
  ];
}

export function getMockTranscripts(roomId: string): TranscriptSegment[] {
  return [
    {
      id: 'tr-1',
      roomId,
      speakerId: 'user-2',
      speakerName: 'Ayşe',
      text: 'Bugünkü toplantıda yeni arayüz güncellemelerini değerlendireceğiz.',
      language: 'tr-TR',
      spokenAt: new Date(Date.now() - 480000).toISOString(),
    },
    {
      id: 'tr-2',
      roomId,
      speakerId: 'user-3',
      speakerName: 'Mehmet',
      text: 'Frontend tarafında gereksiz bağımlılıklar temizlendi ve performans iyileştirildi.',
      language: 'tr-TR',
      spokenAt: new Date(Date.now() - 240000).toISOString(),
    },
  ];
}

export const AI_MODELS: AIModelOption[] = [
  {
    id: 'p3',
    name: 'P3 (Phi-3 Mini 3.8B)',
    tier: 'low',
    tierLabel: 'Düşük Performans / Eco',
    vramUsage: '2.4 GB VRAM',
    speedLabel: 'Çok Hızlı',
    description: 'Yüksek sunucu yoğunluğunda düşük kaynak tüketimiyle kesintisiz özet ve altyazı.',
  },
  {
    id: 'gemma',
    name: 'Gemma 2 (2B)',
    tier: 'medium',
    tierLabel: 'Orta Performans',
    vramUsage: '1.8 GB VRAM',
    speedLabel: 'Hızlı & Dengeli',
    description: 'Günlük toplantılar için hafif, hızlı ve dengeli doğruluk sunar.',
  },
  {
    id: 'qwen',
    name: 'Qwen 2.5 (7B)',
    tier: 'medium',
    tierLabel: 'Orta-Yüksek Performans',
    vramUsage: '5.2 GB VRAM',
    speedLabel: 'Dengeli+',
    description: 'Çok dilli toplantı notları ve teknik terimlerde güçlü 7B model.',
  },
  {
    id: 'glm',
    name: 'GLM-4 (9B)',
    tier: 'high',
    tierLabel: 'Yüksek Performans',
    vramUsage: '6.4 GB VRAM',
    speedLabel: 'Derin Analiz',
    description: 'Sunucu yükü düşükken en yüksek doğrulukta AI özet ve transkripsiyon sağlar.',
  },
];

const SERVER_LOAD_KEY = 'vidsync_mock_server_load';
const INSTALLED_MODELS_KEY = 'vidsync_installed_models';
const DEFAULT_INSTALLED_MODELS: AIModelOption['id'][] = ['p3', 'gemma'];

export function getInstalledModelIds(): AIModelOption['id'][] {
  try {
    const saved = localStorage.getItem(INSTALLED_MODELS_KEY);
    if (saved) {
      const parsed = JSON.parse(saved) as AIModelOption['id'][];
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // ignore
  }
  localStorage.setItem(INSTALLED_MODELS_KEY, JSON.stringify(DEFAULT_INSTALLED_MODELS));
  return DEFAULT_INSTALLED_MODELS;
}

export function installMockModel(modelId: AIModelOption['id']): AIModelOption['id'][] {
  const current = getInstalledModelIds();
  if (current.includes(modelId)) return current;
  const updated = [...current, modelId];
  localStorage.setItem(INSTALLED_MODELS_KEY, JSON.stringify(updated));
  window.dispatchEvent(new CustomEvent('vidsync-models-updated', { detail: updated }));
  return updated;
}

export function uninstallMockModel(modelId: AIModelOption['id']): AIModelOption['id'][] {
  const current = getInstalledModelIds();
  if (current.length <= 1) return current;
  const updated = current.filter((id) => id !== modelId);
  localStorage.setItem(INSTALLED_MODELS_KEY, JSON.stringify(updated));
  window.dispatchEvent(new CustomEvent('vidsync-models-updated', { detail: updated }));
  return updated;
}

export function getMockServerStats(): ServerStats {
  const overallLoad = 28;
  const cpuPercent = 26;
  const gpuPercent = 30;
  const ramPercent = 34;
  const activeStreams = 4;

  return {
    cpuPercent,
    gpuPercent,
    ramPercent,
    activeStreams,
    maxStreams: 16,
    overallLoad,
    nodeName: 'On-Premise Cloud Node #01',
    updatedAt: new Date().toISOString(),
  };
}

export function setMockServerLoad(load: number): ServerStats {
  localStorage.setItem(SERVER_LOAD_KEY, String(Math.max(15, Math.min(95, load))));
  return getMockServerStats();
}

const stepMetric = (current: number, maxStep: number, min = 15, max = 42): number => {
  const step = Math.floor(Math.random() * maxStep) + 1;
  const dir = Math.random() < 0.5 ? -1 : 1;
  const next = current + dir * step;
  if (next < min) return current + step;
  if (next > max) return current - step;
  return next;
};

export function fluctuateServerStats(current: ServerStats): ServerStats {
  const cpuPercent = stepMetric(current.cpuPercent, 4, 15, 42);
  const gpuPercent = stepMetric(current.gpuPercent, 5, 16, 44);
  const ramPercent = stepMetric(current.ramPercent, 2, 22, 45);
  const overallLoad = Math.round((cpuPercent + gpuPercent + ramPercent) / 3);

  return {
    ...current,
    cpuPercent,
    gpuPercent,
    ramPercent,
    overallLoad,
    activeStreams: Math.max(1, Math.round((overallLoad / 100) * current.maxStreams)),
    updatedAt: new Date().toISOString(),
  };
}

export function getRecommendedModel(
  overallLoad: number,
  installedIds?: AIModelOption['id'][]
): {
  model: AIModelOption;
  reason: string;
} {
  const pool = installedIds?.length
    ? AI_MODELS.filter((m) => installedIds.includes(m.id))
    : AI_MODELS;
  const pick = (preferredId: AIModelOption['id'], fallback: AIModelOption) =>
    pool.find((m) => m.id === preferredId) ?? fallback;

  if (overallLoad >= 75) {
    const model = pick('p3', pool[0]);
    return {
      model,
      reason: `Sunucu yoğunluğu yüksek (%${overallLoad}). Kaynakları korumak için ${model.name} öneriliyor.`,
    };
  }
  if (overallLoad >= 45) {
    const preferred = overallLoad >= 60 ? 'gemma' : 'qwen';
    const model = pick(preferred, pool[0]);
    return {
      model,
      reason: `Sunucu yoğunluğu orta seviyede (%${overallLoad}). Dengeli performans için ${model.name} öneriliyor.`,
    };
  }
  const highModel = pick('glm', pool[pool.length - 1]);
  return {
    model: highModel,
    reason: `Sunucu yoğunluğu düşük (%${overallLoad}). En yüksek kalite için ${highModel.name} öneriliyor.`,
  };
}

export function getMockChatbotReply(query: string): string {
  const q = query.toLowerCase();
  if (q.includes('oda') || q.includes('room')) {
    return 'Dashboard üzerinden "Create New Room" butonuna tıklayarak yeni bir toplantı odası oluşturabilirsiniz.';
  }
  if (q.includes('özet') || q.includes('summary')) {
    return 'Toplantı sırasında "Send Summary" butonunu kullanarak yapay zeka destekli toplantı özetini katılımcılara e-posta ile gönderebilirsiniz.';
  }
  if (q.includes('altyazı') || q.includes('transkript') || q.includes('caption')) {
    return 'Görüşme aktifken kontrol çubuğundaki "Captions" butonuna basarak canlı yapay zeka transkripsiyonunu başlatabilirsiniz.';
  }
  return `Demo modundasınız. "${query}" sorunuz için VidSync AI Asistanı şu an örnek yanıt üretiyor.`;
}
