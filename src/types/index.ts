export interface User {
  id: string;
  firstName: string;
  middleName: string;
  lastName: string;
  email: string;
  profilePicture: string;
}

export interface LoginData {
  email: string;
  password: string;
}

export interface RegisterData {
  firstName: string;
  middleName: string;
  lastName: string;
  email: string;
  password: string;
}

export interface AuthResponse {
  user: User;
  token: string;
}

export interface AuthContextType {
  user: User | null;
  token: string | null;
  login: (data: LoginData) => Promise<void>;
  register: (data: RegisterData) => Promise<void>;
  logout: () => void;
  isAuthenticated: boolean;
  isLoading: boolean;
}

export interface Room {
  id: string;
  name: string;
  createdAt?: string;
  expiresAt?: string | null;
  isActive?: boolean;
  summary?: string | null;
}

export interface CreateRoomPayload {
  name: string;
  expiresAt?: string | null;
}

export interface Participant {
  id: string;
  firstName: string;
}

export interface ChatMessage {
  id: string;
  content: string;
  sentAt: string;
  senderId: string;
  senderName: string;
  roomId: string;
}

export interface ChatBotMessage {
  id: number;
  text: string;
  sender: 'user' | 'bot';
}

export type AIModelTier = 'low' | 'medium' | 'high';

export interface AIModelOption {
  id: 'gemma' | 'p3' | 'glm' | 'qwen';
  name: string;
  tier: AIModelTier;
  tierLabel: string;
  vramUsage: string;
  speedLabel: string;
  description: string;
}

export interface ServerStats {
  cpuPercent: number;
  gpuPercent: number;
  ramPercent: number;
  activeStreams: number;
  maxStreams: number;
  overallLoad: number;
  nodeName: string;
  updatedAt: string;
}
