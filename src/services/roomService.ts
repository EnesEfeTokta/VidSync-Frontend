import axios from "axios";
import type { CreateRoomPayload } from "../types/CreateRoomPayload";
import type { Room } from "../types/Room";

const BASE_URL = import.meta.env.VITE_API_URL;
const API_URL = `${BASE_URL}/api`;

export interface TranscriptSegment {
  id: string;
  roomId: string;
  speakerId: string;
  text: string;
  language: string;
  spokenAt: string;
  speakerName: string;
}

const getAuthHeaders = () => {
  const token = localStorage.getItem("authToken");
  if (!token) {
    throw new Error("No auth token found");
  }
  return {
    Authorization: `Bearer ${token}`,
  };
};

const getRooms = async (): Promise<Room[]> => {
  const response = await axios.get<Room[]>(`${API_URL}/rooms`, {
    headers: getAuthHeaders(),
  });
  return response.data;
};

const getRoom = async (roomId: string): Promise<Room> => {
  const response = await axios.get<Room>(`${API_URL}/rooms/${roomId}`, {
    headers: getAuthHeaders(),
  });
  return response.data;
};

const createRoom = async (payload: CreateRoomPayload): Promise<Room> => {
  const response = await axios.post<Room>(`${API_URL}/rooms`, payload, {
    headers: getAuthHeaders(),
  });
  return response.data;
};

const getRoomTranscripts = async (roomId: string): Promise<TranscriptSegment[]> => {
  const response = await axios.get<TranscriptSegment[]>(
    `${API_URL}/rooms/${roomId}/transcripts`,
    { headers: getAuthHeaders() }
  );
  return response.data;
};

export const sendMeetingSummary = async (roomId: string, token: string): Promise<void> => {
  if (!BASE_URL) {
    throw new Error("API base URL is not configured in environment variables (VITE_API_URL).");
  }

  const response = await fetch(`${API_URL}/rooms/${roomId}/summarize`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
  });

  if (!response.ok) {
    let errorMessage = `Summary could not be sent. Server status: ${response.status} ${response.statusText}`;
    try {
      const errorData = await response.json();
      if (errorData.message) errorMessage = errorData.message;
    } catch {
      // ignore JSON parse error
    }
    throw new Error(errorMessage);
  }
};

export const roomService = {
  getRooms,
  getRoom,
  createRoom,
  getRoomTranscripts,
  sendMeetingSummary,
};
