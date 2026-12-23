import React, { useEffect, useState, useRef, useCallback } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { signalrService } from '../../services/signalrService';
import { transcriptionService, type SpeakerInfo } from '../../services/transcriptionService';
import { useAuth } from '../../context/useAuth';
import { webRtcService } from '../../services/webRtcService';
import { roomService, type TranscriptSegment } from '../../services/roomService';
import { AI_MODELS, getRecommendedModel } from '../../services/mockData';
import ParticipantList from '../../components/ParticipantList';
import ChatWindow from '../../components/ChatWindow';
import type { AIModelOption, Participant, ChatMessage, ServerStats } from '../../types';

import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  PhoneOff,
  PhoneCall,
  Users,
  MessageSquare,
  PanelRightClose,
  PanelRightOpen,
  FileText,
  Captions,
  ArrowLeft,
  Link2,
  Check,
  Clock,
  Cpu,
  ChevronDown,
  Sparkles,
} from 'lucide-react';

import './RoomPageStyles.css';

interface LiveTranscriptItem {
  id: string;
  speakerName: string;
  text: string;
  spokenAt: string;
}

const formatDuration = (totalSeconds: number): string => {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
};

const RoomPage = () => {
  const { roomId } = useParams<{ roomId: string }>();
  const navigate = useNavigate();
  const { user, token } = useAuth();

  const [roomName, setRoomName] = useState<string>('Meeting Room');
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [isCallActive, setIsCallActive] = useState(false);
  const [activePeerName, setActivePeerName] = useState<string>('Participant');
  const [hasRemoteVideo, setHasRemoteVideo] = useState(false);
  const [callSeconds, setCallSeconds] = useState(0);

  const [isAudioEnabled, setIsAudioEnabled] = useState(true);
  const [isVideoEnabled, setIsVideoEnabled] = useState(true);
  const [hasLocalVideo, setHasLocalVideo] = useState(false);
  const [isTranscriptionActive, setIsTranscriptionActive] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [transcripts, setTranscripts] = useState<LiveTranscriptItem[]>([]);
  const [newMessage, setNewMessage] = useState('');

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'participants' | 'chat' | 'transcripts'>('participants');
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [isSummarizing, setIsSummarizing] = useState(false);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [serverStats, setServerStats] = useState<ServerStats | null>(null);
  const [installedModels, setInstalledModels] = useState<AIModelOption['id'][]>(['p3', 'gemma']);
  const [selectedModelId, setSelectedModelId] = useState<AIModelOption['id']>('gemma');
  const [isModelMenuOpen, setIsModelMenuOpen] = useState(false);

  const peerUserIdRef = useRef<string | null>(null);
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  useEffect(() => {
    const syncModels = () => {
      roomService.getInstalledModels().then((ids) => {
        setInstalledModels(ids);
        setSelectedModelId((prev) => (ids.includes(prev) ? prev : ids[0]));
      }).catch(() => {});
    };
    window.addEventListener('vidsync-models-updated', syncModels);
    window.addEventListener('storage', syncModels);
    return () => {
      window.removeEventListener('vidsync-models-updated', syncModels);
      window.removeEventListener('storage', syncModels);
    };
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setServerStats((prev) => (prev ? roomService.fluctuateServerStats(prev) : prev));
    }, 3500);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!isCallActive) {
      setCallSeconds(0);
      return;
    }
    const timer = window.setInterval(() => {
      setCallSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [isCallActive]);

  useEffect(() => {
    if (!isCallActive) return;
    const stream = webRtcService.getLocalStream();
    if (localVideoRef.current && stream && stream.getVideoTracks().length > 0) {
      localVideoRef.current.srcObject = stream;
      localVideoRef.current.play().catch(() => {});
      setHasLocalVideo(true);
    } else {
      setHasLocalVideo(false);
    }
  }, [isCallActive]);

  const handleHangUp = useCallback(() => {
    transcriptionService.stopRecording();
    setIsTranscriptionActive(false);
    webRtcService.closeConnection();
    if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
    if (localVideoRef.current) localVideoRef.current.srcObject = null;
    setIsCallActive(false);
    setHasRemoteVideo(false);
    setHasLocalVideo(false);
    peerUserIdRef.current = null;
    setIsAudioEnabled(true);
    setIsVideoEnabled(true);
  }, []);

  const setupWebRTCConnection = useCallback(
    async (targetUserId: string, isInitiator: boolean, targetName?: string) => {
      if (!targetUserId) return;
      try {
        const localStream = await webRtcService.startLocalStream();
        const hasVideo = localStream.getVideoTracks().length > 0;
        setHasLocalVideo(hasVideo);
        if (!hasVideo) {
          const reason = webRtcService.getLastMediaError();
          if (reason) showToast(reason);
        }
        setIsCallActive(true);
        setActivePeerName(targetName || 'Participant');
        peerUserIdRef.current = targetUserId;
        setIsAudioEnabled(true);
        setIsVideoEnabled(hasVideo);

        const handleRemoteStream = (stream: MediaStream) => {
          if (!stream || !stream.active || stream.getTracks().length === 0) return;
          const videoElement = remoteVideoRef.current;
          if (videoElement && videoElement.srcObject !== stream) {
            videoElement.srcObject = stream;
            setHasRemoteVideo(stream.getVideoTracks().length > 0);
            videoElement.play().catch((err) => console.error('Remote video could not be played:', err));
          }
        };

        webRtcService.createPeerConnection(handleRemoteStream, targetUserId);
        if (isInitiator) {
          await webRtcService.createOffer(targetUserId);
        }
      } catch (err) {
        console.error('WebRTC setup failed', err);
        handleHangUp();
      }
    },
    [handleHangUp, showToast]
  );

  useEffect(() => {
    if (!roomId || !user || !token) return;
    let isComponentMounted = true;

    const onExistingParticipants = (existingUsers: Participant[]) => {
      if (isComponentMounted) {
        setParticipants([
          { id: user.id, firstName: user.firstName },
          ...existingUsers.filter((p) => p.id !== user.id),
        ]);
      }
    };
    const onUserJoined = (joinedUser: Participant) => {
      if (isComponentMounted) {
        setParticipants((prev) =>
          prev.find((p) => p.id === joinedUser.id) ? prev : [...prev, joinedUser]
        );
      }
    };
    const onUserLeft = (leftUserId: string) => {
      if (isComponentMounted) {
        setParticipants((prev) => prev.filter((p) => p.id !== leftUserId));
        if (peerUserIdRef.current === leftUserId) {
          showToast('The participant left the meeting.');
          handleHangUp();
        }
      }
    };
    const onReceiveMessage = (receivedMessage: ChatMessage) => {
      if (isComponentMounted) setMessages((prev) => [...prev, receivedMessage]);
    };
    const onReceiveTranscript = (text: string, isFinal: boolean, speakerInfo: SpeakerInfo) => {
      if (!isComponentMounted || !isFinal || !text.trim()) return;
      setTranscripts((prev) => [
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
        const [roomInfo, history, stats, installed] = await Promise.all([
          roomService.getRoom(roomId).catch(() => null),
          roomService.getRoomMessages(roomId),
          roomService.getServerStats().catch(() => null),
          roomService.getInstalledModels().catch(() => ['p3', 'gemma'] as AIModelOption['id'][]),
        ]);
        if (isComponentMounted) {
          if (roomInfo?.name) setRoomName(roomInfo.name);
          setMessages(history);
          setInstalledModels(installed);
          if (stats) {
            setServerStats(stats);
            setSelectedModelId(getRecommendedModel(stats.overallLoad, installed).model.id);
          } else {
            setSelectedModelId(installed[0]);
          }
        }

        try {
          const pastTranscripts: TranscriptSegment[] = await roomService.getRoomTranscripts(roomId);
          if (isComponentMounted) {
            setTranscripts(
              pastTranscripts.map((t) => ({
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
        signalrService.invoke('leaveRoom', roomId).catch((err) => console.error('Error leaving room:', err));
      }
      signalrService.disconnect();

      transcriptionService.offReceiveTranscript();
      transcriptionService.leaveSession(roomId).catch(() => {});
      transcriptionService.disconnect().catch(() => {});
    };
  }, [roomId, user, token, handleHangUp, setupWebRTCConnection, showToast]);

  const handleCallUser = async (targetUserId: string) => {
    if (isCallActive) return;
    const target = participants.find((p) => p.id === targetUserId);
    await setupWebRTCConnection(targetUserId, true, target?.firstName);
  };

  const handleQuickStartCall = async () => {
    const firstOther = participants.find((p) => p.id !== user?.id);
    if (firstOther) {
      await handleCallUser(firstOther.id);
    } else {
      await setupWebRTCConnection('self-preview', false, user?.firstName || 'Studio');
    }
  };

  const handleToggleAudio = () => {
    const next = !isAudioEnabled;
    webRtcService.toggleAudio(next);
    setIsAudioEnabled(next);
  };

  const handleToggleVideo = async () => {
    if (!hasLocalVideo) {
      try {
        const stream = await webRtcService.startLocalStream();
        const hasVideo = stream.getVideoTracks().length > 0;
        setHasLocalVideo(hasVideo);
        if (hasVideo && localVideoRef.current) {
          localVideoRef.current.srcObject = stream;
          localVideoRef.current.play().catch(() => {});
          setIsVideoEnabled(true);
          return;
        }
        const reason = webRtcService.getLastMediaError();
        showToast(reason || 'Kamera açılamadı.');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Kamera açılamadı.');
      }
      return;
    }
    const next = !isVideoEnabled;
    webRtcService.toggleVideo(next);
    setIsVideoEnabled(next);
  };

  const handleToggleTranscription = () => {
    if (!roomId) return;
    if (isTranscriptionActive) {
      transcriptionService.stopRecording();
      setIsTranscriptionActive(false);
      showToast('Live AI captions stopped.');
    } else {
      const localStream = webRtcService.getLocalStream();
      if (!localStream) return;
      transcriptionService.startRecording(roomId, localStream, 'tr-TR');
      setIsTranscriptionActive(true);
      setActiveTab('transcripts');
      showToast('Live AI captions started.');
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newMessage.trim() === '') return;
    try {
      await signalrService.invoke('sendMessage', newMessage);
      setNewMessage('');
    } catch (err) {
      console.error('Could not send message:', err);
    }
  };

  const handleSendSummary = async () => {
    if (isSummarizing || !roomId || !token) return;
    setIsSummarizing(true);
    try {
      await roomService.sendMeetingSummary(roomId, selectedModelId);
      const modelName = AI_MODELS.find((m) => m.id === selectedModelId)?.name ?? selectedModelId;
      showToast(`AI summary (${modelName}) generated and queued for participants' email.`);
    } catch (err) {
      console.error('Summary sending error:', err);
      showToast(err instanceof Error ? err.message : 'Summary could not be sent.');
    } finally {
      setIsSummarizing(false);
    }
  };

  const handleCopyInvite = async () => {
    if (!roomId) return;
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/rooms/${roomId}`);
      setCopiedInvite(true);
      setTimeout(() => setCopiedInvite(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  if (isLoading) {
    return (
      <div className="room-loading-screen">
        <div className="skype-spinner" />
        <p>Connecting to meeting studio...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="room-loading-screen">
        <h2>Could not join room</h2>
        <p>{error}</p>
        <button className="lobby-start-btn" onClick={() => navigate('/dashboard')}>
          <ArrowLeft size={16} /> Back to Dashboard
        </button>
      </div>
    );
  }

  const latestTranscript = transcripts[transcripts.length - 1];
  const availableModels = AI_MODELS.filter((m) => installedModels.includes(m.id));
  const selectedModel = availableModels.find((m) => m.id === selectedModelId) ?? availableModels[0] ?? AI_MODELS[0];
  const recommendation = serverStats ? getRecommendedModel(serverStats.overallLoad, installedModels) : null;

  return (
    <div className={`room-page-layout ${isSidebarOpen ? 'sidebar-open' : 'sidebar-closed'}`}>
      <main className="main-content-area">
        <header className="room-topbar">
          <div className="topbar-left">
            <button
              className="topbar-back-btn"
              onClick={() => navigate('/dashboard')}
              title="Back to Dashboard"
            >
              <ArrowLeft size={18} />
            </button>
            <div className="topbar-title-group">
              <h1>{roomName}</h1>
              <div className="topbar-badges">
                <span className="topbar-pill">
                  <Users size={13} /> {participants.length} in room
                </span>
                {isCallActive && (
                  <span className="topbar-pill live-timer">
                    <span className="live-dot" />
                    <Clock size={13} /> {formatDuration(callSeconds)}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="topbar-right">
            <div className="model-selector-wrap">
              <button
                type="button"
                className="topbar-action-btn model-selector-btn"
                onClick={() => setIsModelMenuOpen((prev) => !prev)}
                title="Select On-Premise AI Model"
              >
                <Cpu size={15} />
                <span>{selectedModel.name}</span>
                {serverStats && <span className="load-chip">%{serverStats.overallLoad}</span>}
                <ChevronDown size={14} />
              </button>

              {isModelMenuOpen && (
                <div className="model-popover">
                  <div className="model-popover-header">
                    <strong>On-Premise AI Model Seçimi</strong>
                    {recommendation && (
                      <p>
                        <Sparkles size={13} /> {recommendation.reason}
                      </p>
                    )}
                  </div>
                  <div className="model-options-list">
                    {availableModels.map((model) => {
                      const isSelected = model.id === selectedModel.id;
                      const isRecommended = recommendation?.model.id === model.id;
                      return (
                        <button
                          key={model.id}
                          type="button"
                          className={`model-option-item ${isSelected ? 'selected' : ''}`}
                          onClick={() => {
                            setSelectedModelId(model.id);
                            setIsModelMenuOpen(false);
                            showToast(`AI model switched to ${model.name}`);
                          }}
                        >
                          <div className="model-option-top">
                            <span className="model-option-name">{model.name}</span>
                            <div className="model-badges">
                              {isRecommended && <span className="badge-recommended">Önerilen</span>}
                              <span className={`badge-tier tier-${model.tier}`}>{model.tierLabel}</span>
                            </div>
                          </div>
                          <p className="model-option-desc">{model.description}</p>
                          <div className="model-option-meta">
                            <span>{model.vramUsage}</span>
                            <span>·</span>
                            <span>{model.speedLabel}</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <button className="topbar-action-btn" onClick={handleCopyInvite}>
              {copiedInvite ? <Check size={15} /> : <Link2 size={15} />}
              <span>{copiedInvite ? 'Link Copied' : 'Invite'}</span>
            </button>
            <button
              className="topbar-action-btn"
              onClick={() => setIsSidebarOpen((prev) => !prev)}
              title={isSidebarOpen ? 'Hide side panel' : 'Show side panel'}
            >
              {isSidebarOpen ? <PanelRightClose size={16} /> : <PanelRightOpen size={16} />}
            </button>
          </div>
        </header>

        {toastMessage && <div className="room-toast">{toastMessage}</div>}

        <div className="video-player-wrapper">
          <video ref={remoteVideoRef} className="remote-video" autoPlay playsInline />

          {isCallActive && !hasRemoteVideo && (
            <div className="remote-avatar-stage">
              <div className="skype-ring">
                <div className="skype-avatar-lg">
                  {activePeerName.charAt(0).toUpperCase()}
                </div>
              </div>
              <h2>{activePeerName}</h2>
              <p>Connected · HD Audio &amp; SignalR</p>
            </div>
          )}

          {isCallActive && (
            <div className="local-pip-card">
              <video ref={localVideoRef} className="local-video-pip" autoPlay playsInline muted />
              {(!isVideoEnabled || !hasLocalVideo) && (
                <div className="local-pip-off">
                  {(user?.firstName?.[0] ?? 'Y').toUpperCase()}
                </div>
              )}
              <div className="local-pip-badge">
                <span>You</span>
                {!isAudioEnabled && <MicOff size={12} className="muted-icon" />}
              </div>
            </div>
          )}

          {!isCallActive && (
            <div className="video-placeholder">
              <div className="lobby-card">
                <div className="lobby-avatars">
                  {participants.slice(0, 4).map((p) => (
                    <span key={p.id} className="lobby-avatar" title={p.firstName}>
                      {p.firstName.charAt(0).toUpperCase()}
                    </span>
                  ))}
                </div>
                <h2>Ready to join {roomName}?</h2>
                <p>
                  {participants.length > 1
                    ? `${participants.length - 1} other participant(s) are in the room. Start a call anytime.`
                    : 'Share the invite link or wait for participants to join.'}
                </p>
                <button className="lobby-start-btn" onClick={handleQuickStartCall}>
                  <PhoneCall size={18} />
                  <span>Start Call Now</span>
                </button>
              </div>
            </div>
          )}

          {isCallActive && isTranscriptionActive && latestTranscript && (
            <div className="live-caption-banner">
              <strong>{latestTranscript.speakerName}:</strong> {latestTranscript.text}
            </div>
          )}
        </div>

        {isCallActive && (
          <div className="room-controls">
            <button
              className={`control-btn ${!isAudioEnabled ? 'is-off' : ''}`}
              onClick={handleToggleAudio}
              title={isAudioEnabled ? 'Mute Microphone' : 'Unmute Microphone'}
            >
              {isAudioEnabled ? <Mic size={20} /> : <MicOff size={20} />}
              <span>{isAudioEnabled ? 'Mute' : 'Unmute'}</span>
            </button>

            <button
              className={`control-btn ${!isVideoEnabled ? 'is-off' : ''}`}
              onClick={handleToggleVideo}
              title={isVideoEnabled ? 'Turn Off Camera' : 'Turn On Camera'}
            >
              {isVideoEnabled ? <Video size={20} /> : <VideoOff size={20} />}
              <span>{isVideoEnabled ? 'Camera' : 'Start Cam'}</span>
            </button>

            <button
              className={`control-btn ${isTranscriptionActive ? 'is-active' : ''}`}
              onClick={handleToggleTranscription}
              title={isTranscriptionActive ? 'Stop Live AI Transcription' : 'Start Live AI Transcription'}
            >
              <Captions size={20} />
              <span>{isTranscriptionActive ? 'Captions On' : 'Captions'}</span>
            </button>

            <button
              className="control-btn"
              onClick={() => {
                setIsSidebarOpen(true);
                setActiveTab('chat');
              }}
              title="Open Chat"
            >
              <MessageSquare size={20} />
              <span>Chat</span>
            </button>

            <button
              className="control-btn"
              onClick={handleSendSummary}
              disabled={isSummarizing}
              title="Generate & Email AI Meeting Summary"
            >
              <FileText size={20} />
              <span>{isSummarizing ? 'Sending...' : 'AI Summary'}</span>
            </button>

            <button className="control-btn hang-up" onClick={handleHangUp} title="End Call">
              <PhoneOff size={20} />
              <span>Leave</span>
            </button>
          </div>
        )}
      </main>

      <aside className="sidebar-area">
        <div className="sidebar-tabs">
          <button
            className={`tab-btn ${activeTab === 'participants' ? 'active' : ''}`}
            onClick={() => setActiveTab('participants')}
          >
            <Users size={15} /> <span>Katılımcılar ({participants.length})</span>
          </button>
          <button
            className={`tab-btn ${activeTab === 'chat' ? 'active' : ''}`}
            onClick={() => setActiveTab('chat')}
          >
            <MessageSquare size={15} /> <span>Sohbet</span>
          </button>
          <button
            className={`tab-btn ${activeTab === 'transcripts' ? 'active' : ''}`}
            onClick={() => setActiveTab('transcripts')}
          >
            <Captions size={15} /> <span>AI Notları</span>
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
            <div className="transcripts-panel">
              {transcripts.length === 0 ? (
                <p className="transcripts-empty">
                  No transcripts yet. Click <strong>Captions</strong> during a call to start live AI transcription.
                </p>
              ) : (
                transcripts.map((item) => (
                  <div key={item.id} className="transcript-card">
                    <div className="transcript-meta">
                      <strong>{item.speakerName}</strong>
                      <span>{new Date(item.spokenAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                    </div>
                    <p>{item.text}</p>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
};

export default RoomPage;
