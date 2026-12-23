import * as signalR from "@microsoft/signalr";
import { HubConnectionState } from "@microsoft/signalr";

export interface SpeakerInfo {
  speakerId: string;
  speakerName: string;
  spokenAt: string;
}

class TranscriptionService {
  private connection: signalR.HubConnection;
  private token: string | null = null;
  private recordingTimer: number | null = null;
  private activeRecorder: MediaRecorder | null = null;
  private isRecording = false;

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
    if (this.connection.state === HubConnectionState.Connected) {
      return;
    }
    this.token = authToken;
    await this.connection.start();
  }

  public async disconnect(): Promise<void> {
    this.stopRecording();
    if (this.connection.state !== HubConnectionState.Connected) {
      return;
    }
    await this.connection.stop();
  }

  public async joinSession(sessionId: string): Promise<void> {
    if (this.connection.state === HubConnectionState.Connected) {
      await this.connection.invoke("JoinSession", sessionId);
    }
  }

  public async leaveSession(sessionId: string): Promise<void> {
    if (this.connection.state === HubConnectionState.Connected) {
      await this.connection.invoke("LeaveSession", sessionId);
    }
  }

  public onReceiveTranscript(
    callback: (text: string, isFinal: boolean, speakerInfo: SpeakerInfo) => void
  ): void {
    this.connection.on("ReceiveTranscript", callback);
  }

  public offReceiveTranscript(): void {
    this.connection.off("ReceiveTranscript");
  }

  public startRecording(sessionId: string, stream: MediaStream, language = "tr-TR"): void {
    if (this.isRecording) return;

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
      this.recordingTimer = null;
    }
    if (this.activeRecorder && this.activeRecorder.state === "recording") {
      this.activeRecorder.stop();
    }
    this.activeRecorder = null;
  }
}

export const transcriptionService = new TranscriptionService();
