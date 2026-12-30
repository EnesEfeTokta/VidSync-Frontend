import * as signalR from "@microsoft/signalr";
import { HubConnectionState } from "@microsoft/signalr";
import { IS_MOCK_MODE, getMockUser } from "./mockData";

export interface SpeakerInfo {
  speakerId: string;
  speakerName: string;
  spokenAt: string;
}

type TranscriptCallback = (text: string, isFinal: boolean, speakerInfo: SpeakerInfo) => void;

const MOCK_LIVE_LINES = [
  "Şu an canlı yapay zeka altyazı demosu aktif.",
  "Backend bağlandığında gerçek zamanlı ses dökümü buradan akacaktır.",
  "Toplantı özeti özelliği konuşma kayıtlarını e-posta olarak gönderir.",
];

class TranscriptionService {
  private connection: signalR.HubConnection;
  private token: string | null = null;
  private connectPromise: Promise<void> | null = null;
  private disconnectPromise: Promise<void> | null = null;
  private recordingTimer: number | null = null;
  private activeRecorder: MediaRecorder | null = null;
  private isRecording = false;
  private mockCallback: TranscriptCallback | null = null;
  private mockLineIndex = 0;

  constructor() {
    const hubUrl = `${import.meta.env.VITE_API_URL}/transcriptionhub`;
    this.connection = new signalR.HubConnectionBuilder()
      .withUrl(hubUrl, {
        accessTokenFactory: () => this.token || "",
      })
      .withAutomaticReconnect()
      .build();
  }

  public async connect(authToken: string): Promise<void> {
    if (IS_MOCK_MODE) {
      this.token = authToken;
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

  public async disconnect(): Promise<void> {
    this.stopRecording();
    if (IS_MOCK_MODE) {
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

  public async joinSession(sessionId: string): Promise<void> {
    if (IS_MOCK_MODE) return;
    if (this.connection.state === HubConnectionState.Connected) {
      await this.connection.invoke("JoinSession", sessionId);
    }
  }

  public async leaveSession(sessionId: string): Promise<void> {
    if (IS_MOCK_MODE) return;
    if (this.connection.state === HubConnectionState.Connected) {
      await this.connection.invoke("LeaveSession", sessionId);
    }
  }

  public onReceiveTranscript(callback: TranscriptCallback): void {
    if (IS_MOCK_MODE) {
      this.mockCallback = callback;
      return;
    }
    this.connection.on("ReceiveTranscript", callback);
  }

  public offReceiveTranscript(): void {
    if (IS_MOCK_MODE) {
      this.mockCallback = null;
      return;
    }
    this.connection.off("ReceiveTranscript");
  }

  public startRecording(sessionId: string, stream: MediaStream, language = "tr-TR"): void {
    if (this.isRecording) return;

    if (IS_MOCK_MODE) {
      this.isRecording = true;
      const emitLine = () => {
        if (!this.isRecording || !this.mockCallback) return;
        const user = getMockUser();
        const text = MOCK_LIVE_LINES[this.mockLineIndex % MOCK_LIVE_LINES.length];
        this.mockLineIndex += 1;
        this.mockCallback(text, true, {
          speakerId: user.id,
          speakerName: user.firstName,
          spokenAt: new Date().toISOString(),
        });
      };
      emitLine();
      this.recordingTimer = window.setInterval(emitLine, 4000);
      return;
    }

    const audioTracks = stream.getAudioTracks();
    if (audioTracks.length === 0) {
      console.warn("No audio tracks available for transcription.");
      return;
    }

    const audioStream = new MediaStream(audioTracks);
    const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
      ? "audio/webm;codecs=opus"
      : "audio/webm";

    this.isRecording = true;

    const recordSegment = () => {
      if (!this.isRecording) return;

      const recorder = new MediaRecorder(audioStream, { mimeType });
      this.activeRecorder = recorder;
      const chunks: Blob[] = [];

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunks.push(event.data);
        }
      };

      recorder.onstop = async () => {
        if (chunks.length > 0 && this.connection.state === HubConnectionState.Connected) {
          try {
            const blob = new Blob(chunks, { type: mimeType });
            const arrayBuffer = await blob.arrayBuffer();
            const bytes = Array.from(new Uint8Array(arrayBuffer));
            await this.connection.invoke("TranscribeAudio", sessionId, bytes, language);
          } catch (err) {
            console.error("Failed to send audio segment for transcription:", err);
          }
        }
        if (this.isRecording) {
          recordSegment();
        }
      };

      recorder.start();
      this.recordingTimer = window.setTimeout(() => {
        if (recorder.state === "recording") {
          recorder.stop();
        }
      }, 4000);
    };

    recordSegment();
  }

  public stopRecording(): void {
    this.isRecording = false;
    if (this.recordingTimer !== null) {
      clearTimeout(this.recordingTimer);
      clearInterval(this.recordingTimer);
      this.recordingTimer = null;
    }
    if (this.activeRecorder && this.activeRecorder.state === "recording") {
      this.activeRecorder.stop();
    }
    this.activeRecorder = null;
  }
}

export const transcriptionService = new TranscriptionService();
