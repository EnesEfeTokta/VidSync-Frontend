import { apiRequest } from "./api";
import {
  DEFAULT_MOCK_USER,
  IS_MOCK_MODE,
  getMockUser,
  saveMockUser,
} from "./mockData";
import type { AuthResponse, LoginData, RegisterData, User } from "../types";

export const authService = {
  login: async (data: LoginData): Promise<AuthResponse> => {
    if (IS_MOCK_MODE) {
      const existing = getMockUser();
      const user: User = {
        ...existing,
        email: data.email || existing.email,
      };
      saveMockUser(user);
      return { user, token: "mock-jwt-token" };
    }
    return apiRequest<AuthResponse>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(data),
    });
  },

  register: async (data: RegisterData): Promise<AuthResponse> => {
    if (IS_MOCK_MODE) {
      const user: User = {
        ...DEFAULT_MOCK_USER,
        id: `user-${Date.now()}`,
        firstName: data.firstName || "Demo",
        middleName: data.middleName || "",
        lastName: data.lastName || "User",
        email: data.email,
      };
      saveMockUser(user);
      return { user, token: "mock-jwt-token" };
    }
    return apiRequest<AuthResponse>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(data),
    });
  },

  me: async (): Promise<User> => {
    if (IS_MOCK_MODE) {
      return getMockUser();
    }
    return apiRequest<User>("/api/auth/me");
  },
};
