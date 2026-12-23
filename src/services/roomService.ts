import { apiRequest } from "./api";
import {
  IS_MOCK_MODE,
  fluctuateServerStats,
  getInstalledModelIds,
  getMockMessages,
  getMockRooms,
  getMockServerStats,
  getMockTranscripts,
  installMockModel,
  saveMockRooms,
  setMockServerLoad,
  uninstallMockModel,
} from "./mockData";
import type { AIModelOption, ChatMessage, CreateRoomPayload, Room, ServerStats } from "../types";

export interface TranscriptSegment {
  id: string;
  roomId: string;
  speakerId: string;
  text: string;
  language: string;
  spokenAt: string;
  speakerName: string;
}

export const roomService = {
  getRooms: async (): Promise<Room[]> => {
    if (IS_MOCK_MODE) return getMockRooms();
    return apiRequest<Room[]>("/api/rooms");
  },

  getRoom: async (roomId: string): Promise<Room> => {
    if (IS_MOCK_MODE) {
      const rooms = getMockRooms();
      return (
        rooms.find((r) => r.id === roomId) ?? {
          id: roomId,
          name: `Room ${roomId}`,
          createdAt: new Date().toISOString(),
          isActive: true,
        }
      );
    }
    return apiRequest<Room>(`/api/rooms/${roomId}`);
  },

  createRoom: async (payload: CreateRoomPayload): Promise<Room> => {
    if (IS_MOCK_MODE) {
      const newRoom: Room = {
        id: `room-${Date.now()}`,
        name: payload.name,
        createdAt: new Date().toISOString(),
        expiresAt: payload.expiresAt ?? null,
        isActive: true,
        summary: null,
      };
      const rooms = getMockRooms();
      saveMockRooms([newRoom, ...rooms]);
      return newRoom;
    }
    return apiRequest<Room>("/api/rooms", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  toggleRoomActive: async (roomId: string, isActive: boolean): Promise<Room[]> => {
    if (IS_MOCK_MODE) {
      const updated = getMockRooms().map((room) =>
        room.id === roomId ? { ...room, isActive } : room
      );
      saveMockRooms(updated);
      return updated;
    }
    await apiRequest<void>(`/api/rooms/${roomId}/status`, {
      method: "PATCH",
      body: JSON.stringify({ isActive }),
    });
    return apiRequest<Room[]>("/api/rooms");
  },

  deleteRoom: async (roomId: string): Promise<Room[]> => {
    if (IS_MOCK_MODE) {
      const updated = getMockRooms().filter((room) => room.id !== roomId);
      saveMockRooms(updated);
      return updated;
    }
    await apiRequest<void>(`/api/rooms/${roomId}`, { method: "DELETE" });
    return apiRequest<Room[]>("/api/rooms");
  },

  getRoomMessages: async (roomId: string): Promise<ChatMessage[]> => {
    if (IS_MOCK_MODE) return getMockMessages(roomId);
    return apiRequest<ChatMessage[]>(`/api/rooms/${roomId}/messages`);
  },

  getRoomTranscripts: async (roomId: string): Promise<TranscriptSegment[]> => {
    if (IS_MOCK_MODE) return getMockTranscripts(roomId);
    return apiRequest<TranscriptSegment[]>(`/api/rooms/${roomId}/transcripts`);
  },

  sendMeetingSummary: async (roomId: string, modelId?: string): Promise<void> => {
    if (IS_MOCK_MODE) return;
    return apiRequest<void>(`/api/rooms/${roomId}/summarize`, {
      method: "POST",
      body: modelId ? JSON.stringify({ modelId }) : undefined,
    });
  },

  getServerStats: async (): Promise<ServerStats> => {
    if (IS_MOCK_MODE) return getMockServerStats();
    return apiRequest<ServerStats>("/api/system/server-stats");
  },

  simulateServerLoad: (load: number): ServerStats => {
    return setMockServerLoad(load);
  },

  fluctuateServerStats: (current: ServerStats): ServerStats => {
    return fluctuateServerStats(current);
  },

  getInstalledModels: async (): Promise<AIModelOption["id"][]> => {
    if (IS_MOCK_MODE) return getInstalledModelIds();
    return apiRequest<AIModelOption["id"][]>("/api/system/models");
  },

  installModel: async (modelId: AIModelOption["id"]): Promise<AIModelOption["id"][]> => {
    if (IS_MOCK_MODE) {
      await new Promise((resolve) => setTimeout(resolve, 900));
      return installMockModel(modelId);
    }
    return apiRequest<AIModelOption["id"][]>(`/api/system/models/${modelId}/install`, {
      method: "POST",
    });
  },

  uninstallModel: async (modelId: AIModelOption["id"]): Promise<AIModelOption["id"][]> => {
    if (IS_MOCK_MODE) {
      return uninstallMockModel(modelId);
    }
    return apiRequest<AIModelOption["id"][]>(`/api/system/models/${modelId}`, {
      method: "DELETE",
    });
  },
};
