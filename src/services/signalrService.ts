import * as signalR from "@microsoft/signalr";
import { HubConnectionState } from "@microsoft/signalr";
import { IS_MOCK_MODE, MOCK_PARTICIPANTS, getMockUser } from "./mockData";

type EventCallback = (...args: never[]) => void;

class SignalRService {
  private connection: signalR.HubConnection;
  private token: string | null = null;
  private connectPromise: Promise<void> | null = null;
  private disconnectPromise: Promise<void> | null = null;
  private mockConnected = false;
  private mockRoomId = "";
  private mockListeners = new Map<string, EventCallback[]>();

  constructor() {
    const hubUrl = `${import.meta.env.VITE_API_URL}/communicationhub`;

    this.connection = new signalR.HubConnectionBuilder()
      .withUrl(hubUrl, {
        accessTokenFactory: () => this.token || "",
      })
      .withAutomaticReconnect()
      .build();
  }

  public async connect(authToken: string) {
    if (IS_MOCK_MODE) {
      this.token = authToken;
      this.mockConnected = true;
      return;
    }
    this.token = authToken;
    if (this.disconnectPromise) {
      await this.disconnectPromise.catch(() => {});
    }
    if (this.connection.state === HubConnectionState.Connected) {
      return;
    }
    if (this.connectPromise) {
      await this.connectPromise;
      return;
    }
    if (this.connection.state !== HubConnectionState.Disconnected) {
      await this.connection.stop().catch(() => {});
    }
    this.connectPromise = this.connection.start().finally(() => {
      this.connectPromise = null;
    });
    await this.connectPromise;
  }

  public async disconnect() {
    if (IS_MOCK_MODE) {
      this.mockConnected = false;
      this.mockListeners.clear();
      return;
    }
    if (this.connectPromise) {
      await this.connectPromise.catch(() => {});
    }
    if (this.connection.state === HubConnectionState.Disconnected) {
      return;
    }
    if (this.disconnectPromise) {
      await this.disconnectPromise;
      return;
    }
    this.disconnectPromise = this.connection.stop().finally(() => {
      this.disconnectPromise = null;
    });
    await this.disconnectPromise;
  }

  public on(eventName: string, callback: (...args: never[]) => void) {
    if (IS_MOCK_MODE) {
      const list = this.mockListeners.get(eventName) ?? [];
      list.push(callback);
      this.mockListeners.set(eventName, list);
      return;
    }
    this.connection.on(eventName, callback);
  }

  public off(eventName: string) {
    if (IS_MOCK_MODE) {
      this.mockListeners.delete(eventName);
      return;
    }
    this.connection.off(eventName);
  }

  private emitMock(eventName: string, ...args: unknown[]) {
    const listeners = this.mockListeners.get(eventName) ?? [];
    for (const cb of listeners) {
      (cb as (...a: unknown[]) => void)(...args);
    }
  }

  public async invoke(methodName: string, ...args: unknown[]) {
    if (IS_MOCK_MODE) {
      if (!this.mockConnected) throw new Error("SignalR mock connection is not active.");
      if (methodName === "joinRoom") {
        this.mockRoomId = String(args[0] ?? "");
        setTimeout(() => this.emitMock("existingParticipants", MOCK_PARTICIPANTS), 50);
      } else if (methodName === "sendMessage") {
        const user = getMockUser();
        this.emitMock("receiveMessage", {
          id: `msg-${Date.now()}`,
          roomId: this.mockRoomId,
          senderId: user.id,
          senderName: user.firstName,
          content: String(args[0] ?? ""),
          sentAt: new Date().toISOString(),
        });
      }
      return;
    }

    if (this.connection.state !== HubConnectionState.Connected) {
      throw new Error("SignalR connection is not active.");
    }
    return await this.connection.invoke(methodName, ...args);
  }

  public isConnected(): boolean {
    if (IS_MOCK_MODE) return this.mockConnected;
    return this.connection.state === HubConnectionState.Connected;
  }
}

export const signalrService = new SignalRService();
