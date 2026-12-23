import React, { useEffect, useState, useRef, useCallback } from 'react';
import { useParams } from 'react-router-dom';
import { signalrService } from '../../services/signalrService';
import { transcriptionService, type SpeakerInfo } from '../../services/transcriptionService';
import { useAuth } from '../../context/AuthContext';
import { webRtcService } from '../../services/webRtcService';
import { roomService, type TranscriptSegment } from '../../services/roomService';
import ParticipantList from '../../components/ParticipantList';
import ChatWindow from '../../components/ChatWindow';
import type { Participant } from '../../types/Participant';
import type { ChatMessage } from '../../types/ChatMessage';

import {
  FaMicrophone, FaMicrophoneSlash,
  FaVideo, FaVideoSlash,
  FaPhoneSlash, FaUsers, FaComment,
  FaChevronRight, FaChevronLeft,
  FaFileAlt, FaClosedCaptioning
} from 'react-icons/fa';

import './RoomPageStyles.css';

interface LiveTranscriptItem {
  id: string;
  speakerName: string;
  text: string;
  spokenAt: string;
}

const RoomPage: React.FC = () => {
  const { roomId } = useParams<{ roomId: string }>();
  const { user, token } = useAuth();

  const [participants, setParticipants] = useState<Participant[]>([]);
  const [isCallActive, setIsCallActive] = useState<boolean>(false);
  const [isAudioEnabled, setIsAudioEnabled] = useState(true);
  const [isVideoEnabled, setIsVideoEnabled] = useState(true);
  const [isTranscriptionActive, setIsTranscriptionActive] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [transcripts, setTranscripts] = useState<LiveTranscriptItem[]>([]);
  const [newMessage, setNewMessage] = useState('');

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'participants' | 'chat' | 'transcripts'>('participants');
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [isSummarizing, setIsSummarizing] = useState(false);

  const peerUserIdRef = useRef<string | null>(null);
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);

  const handleHangUp = useCallback(() => {
    transcriptionService.stopRecording();
    setIsTranscriptionActive(false);
    webRtcService.closeConnection();
    if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
    if (localVideoRef.current) localVideoRef.current.srcObject = null;
    setIsCallActive(false);
    peerUserIdRef.current = null;
    setIsAudioEnabled(true);
    setIsVideoEnabled(true);
  }, []);

  const setupWebRTCConnection = useCallback(async (targetUserId: string, isInitiator: boolean) => {
    if (!targetUserId) {
      console.error("Target user ID is undefined.");
      return;
    }
    try {
      const localStream = await webRtcService.startLocalStream();
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = localStream;
      }
      setIsCallActive(true);
      peerUserIdRef.current = targetUserId;
      setIsAudioEnabled(true);
      setIsVideoEnabled(true);

      const handleRemoteStream = (stream: MediaStream) => {
        if (!stream || !stream.active || stream.getTracks().length === 0) {
          return;
        }
        const videoElement = remoteVideoRef.current;
        if (videoElement && videoElement.srcObject !== stream) {
          videoElement.srcObject = stream;
          videoElement.play().catch(err => console.error("Remote video could not be played:", err));
        }
      };

      webRtcService.createPeerConnection(handleRemoteStream, targetUserId);
      if (isInitiator) {
        await webRtcService.createOffer(targetUserId);
      }
    } catch (err) {
      console.error("WebRTC setup failed", err);
      handleHangUp();
    }
  }, [handleHangUp]);

  useEffect(() => {
    if (!roomId || !user || !token) return;
    let isComponentMounted = true;

    const onExistingParticipants = (existingUsers: Participant[]) => {
      if (isComponentMounted) {
        setParticipants([
          { id: user.id, firstName: user.firstName },
          ...existingUsers.filter(p => p.id !== user.id)
        ]);
      }
    };
    const onUserJoined = (joinedUser: Participant) => {
      if (isComponentMounted) {
        setParticipants(prev => (prev.find(p => p.id === joinedUser.id) ? prev : [...prev, joinedUser]));
      }
    };
    const onUserLeft = (leftUserId: string) => {
      if (isComponentMounted) {
        setParticipants(prev => prev.filter(p => p.id !== leftUserId));
        if (peerUserIdRef.current === leftUserId) {
          alert("The person in the meeting has left the room.");
          handleHangUp();
        }
      }
    };
    const onReceiveMessage = (receivedMessage: ChatMessage) => {
      if (isComponentMounted) setMessages(prev => [...prev, receivedMessage]);
    };
    const onReceiveTranscript = (text: string, isFinal: boolean, speakerInfo: SpeakerInfo) => {
      if (!isComponentMounted || !isFinal || !text.trim()) return;
      setTranscripts(prev => [
        ...prev,
        {
          id: `${speakerInfo.speakerId}-${speakerInfo.spokenAt}-${Math.random()}`,
          speakerName: speakerInfo.speakerName || 'Unknown',
          text,
          spokenAt: speakerInfo.spokenAt,
        },
      ]);
    };

    const initializePage = async () => {
      setIsLoading(true);
      setError(null);
      try {
        const apiBaseUrl = import.meta.env.VITE_API_URL;
        const response = await fetch(`${apiBaseUrl}/api/rooms/${roomId}/messages`, {
          headers: { 'Authorization': `Bearer ${token}` }
        });
        if (!response.ok) throw new Error('Chat history could not be retrieved.');
        const history: ChatMessage[] = await response.json();
        if (isComponentMounted) setMessages(history);

        try {
          const pastTranscripts: TranscriptSegment[] = await roomService.getRoomTranscripts(roomId);
          if (isComponentMounted) {
            setTranscripts(
              pastTranscripts.map(t => ({
                id: t.id,
                speakerName: t.speakerName || 'Unknown',
                text: t.text,
                spokenAt: t.spokenAt,
              }))
            );
          }
        } catch (transcriptErr) {
          console.warn('Could not load past transcripts:', transcriptErr);
        }

        await signalrService.connect(token);
        if (!isComponentMounted) return;

        signalrService.on('existingParticipants', onExistingParticipants);
        signalrService.on('userJoined', onUserJoined);
        signalrService.on('userLeft', onUserLeft);
        signalrService.on('receiveMessage', onReceiveMessage);

        webRtcService.initializeSignaling(async (callerId: string) => {
          if (isComponentMounted && !peerUserIdRef.current) {
            await setupWebRTCConnection(callerId, false);
          }
        });

        await signalrService.invoke('joinRoom', roomId);

        try {
          await transcriptionService.connect(token);
          if (isComponentMounted) {
            transcriptionService.onReceiveTranscript(onReceiveTranscript);
            await transcriptionService.joinSession(roomId);
          }
        } catch (sttErr) {
          console.warn('TranscriptionHub connection failed:', sttErr);
        }
      } catch (err) {
        if (isComponentMounted) {
          setError(err instanceof Error ? err.message : 'An error occurred while connecting to the room.');
        }
      } finally {
        if (isComponentMounted) setIsLoading(false);
      }
    };

    initializePage();

    return () => {
      isComponentMounted = false;
      handleHangUp();
      signalrService.off('existingParticipants');
      signalrService.off('userJoined');
      signalrService.off('userLeft');
      signalrService.off('receiveMessage');
      webRtcService.cleanupSignaling();
      if (signalrService.isConnected()) {
        signalrService.invoke('leaveRoom', roomId).catch(err => console.error("Error leaving room:", err));
      }
      signalrService.disconnect();

      transcriptionService.offReceiveTranscript();
      transcriptionService.leaveSession(roomId).catch(() => {});
      transcriptionService.disconnect().catch(() => {});
    };
  }, [roomId, user, token, handleHangUp, setupWebRTCConnection]);

  const handleCallUser = async (targetUserId: string) => {
    if (isCallActive) return;
    await setupWebRTCConnection(targetUserId, true);
  };

  const handleToggleAudio = () => {
    const newAudioState = !isAudioEnabled;
    webRtcService.toggleAudio(newAudioState);
    setIsAudioEnabled(newAudioState);
  };

  const handleToggleVideo = () => {
    const newVideoState = !isVideoEnabled;
    webRtcService.toggleVideo(newVideoState);
    setIsVideoEnabled(newVideoState);
  };

  const handleToggleTranscription = () => {
    if (!roomId) return;
    if (isTranscriptionActive) {
      transcriptionService.stopRecording();
      setIsTranscriptionActive(false);
    } else {
      const localStream = webRtcService.getLocalStream();
      if (!localStream) return;
      transcriptionService.startRecording(roomId, localStream, 'tr-TR');
      setIsTranscriptionActive(true);
      setActiveTab('transcripts');
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newMessage.trim() === '') return;
    try {
      await signalrService.invoke('sendMessage', newMessage);
      setNewMessage('');
    } catch (error) {
      console.error('Could not send message:', error);
    }
  };

  const handleSendSummary = async () => {
    if (isSummarizing || !roomId || !token) return;
    setIsSummarizing(true);
    try {
      await roomService.sendMeetingSummary(roomId, token);
      alert("Meeting summary is being generated and sent to participants' email addresses.");
    } catch (error) {
      console.error("Summary sending error:", error);
      alert(error instanceof Error ? error.message : 'An unknown error occurred.');
    } finally {
      setIsSummarizing(false);
    }
  };

  if (isLoading) {
    return <div className="loading-overlay"><h1>Room is Loading...</h1></div>;
  }

  if (error) {
    return <div className="error-overlay"><h1>Error</h1><p>{error}</p></div>;
  }

  return (
    <div className={`room-page-layout ${isSidebarOpen ? 'sidebar-open' : 'sidebar-closed'}`}>
      <main className="main-content-area">
        <div className="video-player-wrapper">
          <video ref={remoteVideoRef} className="remote-video" autoPlay playsInline />
          <video ref={localVideoRef} className="local-video-pip" autoPlay playsInline muted />
          {!isCallActive && (
            <div className="video-placeholder">
              <h2>Welcome to the Meeting!</h2>
              <p>To get started, call a participant from the list on the right.</p>
            </div>
          )}
        </div>

        {isCallActive && (
          <div className="room-controls">
            <button className="control-btn" onClick={handleToggleAudio} title={isAudioEnabled ? "Mute Microphone" : "Unmute Microphone"}>
              {isAudioEnabled ? <FaMicrophone /> : <FaMicrophoneSlash />}
              <span>{isAudioEnabled ? "Mute" : "Unmute"}</span>
            </button>
            <button className="control-btn" onClick={handleToggleVideo} title={isVideoEnabled ? "Turn Off Camera" : "Turn On Camera"}>
              {isVideoEnabled ? <FaVideo /> : <FaVideoSlash />}
              <span>{isVideoEnabled ? "Stop" : "Start"}</span>
            </button>
            <button
              className="control-btn"
              onClick={handleToggleTranscription}
              style={isTranscriptionActive ? { backgroundColor: '#10b981', color: '#fff' } : undefined}
              title={isTranscriptionActive ? "Stop Live AI Transcription" : "Start Live AI Transcription"}
            >
              <FaClosedCaptioning />
              <span>{isTranscriptionActive ? "Captions On" : "Captions"}</span>
            </button>
            <button
              className="control-btn"
              onClick={handleSendSummary}
              disabled={isSummarizing}
              title="Generate & Email AI Meeting Summary"
            >
              <FaFileAlt />
              <span>{isSummarizing ? "Sending..." : "Send Summary"}</span>
            </button>
            <button className="control-btn hang-up" onClick={handleHangUp} title="End Call">
              <FaPhoneSlash />
            </button>
          </div>
        )}
      </main>

      <aside className="sidebar-area">
        <div className="sidebar-header">
          <h3 className="sidebar-title">
            {activeTab === 'participants' ? 'Participants' : activeTab === 'chat' ? 'Chat' : 'AI Transcripts'}
          </h3>
        </div>
        <div className="sidebar-tabs">
          <button
            className={`tab-btn ${activeTab === 'participants' ? 'active' : ''}`}
            onClick={() => setActiveTab('participants')}
            title="Show Participants List"
          >
            <FaUsers /> <span>Participants</span>
          </button>
          <button
            className={`tab-btn ${activeTab === 'chat' ? 'active' : ''}`}
            onClick={() => setActiveTab('chat')}
            title="Show Chat Window"
          >
            <FaComment /> <span>Chat</span>
          </button>
          <button
            className={`tab-btn ${activeTab === 'transcripts' ? 'active' : ''}`}
            onClick={() => setActiveTab('transcripts')}
            title="Show Live AI Transcripts"
          >
            <FaClosedCaptioning /> <span>Transcripts</span>
          </button>
        </div>
        <div className="sidebar-content">
          {activeTab === 'participants' ? (
            <ParticipantList
              participants={participants}
              currentUserId={user?.id}
              isCallActive={isCallActive}
              onCallUser={handleCallUser}
            />
          ) : activeTab === 'chat' ? (
            <ChatWindow
              messages={messages}
              currentUserId={user?.id}
              newMessage={newMessage}
              onNewMessageChange={setNewMessage}
              onSendMessage={handleSendMessage}
            />
          ) : (
            <div style={{ padding: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.65rem', overflowY: 'auto', height: '100%' }}>
              {transcripts.length === 0 ? (
                <p style={{ opacity: 0.7, fontSize: '0.9rem', textAlign: 'center', marginTop: '2rem' }}>
                  No transcripts yet. Turn on "Captions" during a call to start live AI transcription.
                </p>
              ) : (
                transcripts.map(item => (
                  <div key={item.id} style={{ padding: '0.5rem 0.75rem', borderRadius: '8px', background: 'rgba(148, 163, 184, 0.12)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', opacity: 0.75, marginBottom: '0.2rem' }}>
                      <strong>{item.speakerName}</strong>
                      <span>{new Date(item.spokenAt).toLocaleTimeString()}</span>
                    </div>
                    <div style={{ fontSize: '0.9rem' }}>{item.text}</div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </aside>

      <button
        className="sidebar-toggle-btn"
        onClick={() => setIsSidebarOpen(!isSidebarOpen)}
        title={isSidebarOpen ? "Hide Panel" : "Show Panel"}
      >
        {isSidebarOpen ? <FaChevronRight /> : <FaChevronLeft />}
      </button>
    </div>
  );
};

export default RoomPage;
