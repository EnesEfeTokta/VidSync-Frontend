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
  MonitorUp,
  MonitorOff,
  Hand,
  Smile,
  LayoutGrid,
  Maximize2,
  Copy,
  RotateCcw,
} from 'lucide-react';

import './RoomPageStyles.css';

interface LiveTranscriptItem {
  id: string;
  speakerName: string;
  text: string;
  spokenAt: string;
}

interface FloatingReaction {
  id: number;
  emoji: string;
  left: number;
}

interface PostMeetingSummary {
  durationSeconds: number;
  modelName: string;
  participantCount: number;
  transcriptCount: number;
}

const REACTION_EMOJIS = ['👍', '👏', '❤️', '🎉', '🔥'];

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
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [viewMode, setViewMode] = useState<'speaker' | 'grid'>('speaker');
  const [isHandRaised, setIsHandRaised] = useState(false);
  const [raisedHands, setRaisedHands] = useState<Record<string, boolean>>({});
  const [isReactionMenuOpen, setIsReactionMenuOpen] = useState(false);
  const [reactions, setReactions] = useState<FloatingReaction[]>([]);

  const [isTranscriptionActive, setIsTranscriptionActive] = useState(false);
  const [captionLanguage, setCaptionLanguage] = useState<'tr-TR' | 'en-US'>('tr-TR');
  const [activeCaption, setActiveCaption] = useState<{ speakerName: string; text: string; isInterim?: boolean } | null>(null);
  const captionTimerRef = useRef<number | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [transcripts, setTranscripts] = useState<LiveTranscriptItem[]>([]);
  const [newMessage, setNewMessage] = useState('');

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'participants' | 'chat' | 'transcripts'>('participants');
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [isSummarizing, setIsSummarizing] = useState(false);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [postMeetingSummary, setPostMeetingSummary] = useState<PostMeetingSummary | null>(null);

  const [serverStats, setServerStats] = useState<ServerStats | null>(null);
  const [installedModels, setInstalledModels] = useState<AIModelOption['id'][]>(['p3', 'gemma']);
  const [selectedModelId, setSelectedModelId] = useState<AIModelOption['id']>('gemma');
  const [isModelMenuOpen, setIsModelMenuOpen] = useState(false);

  const [audioDevices, setAudioDevices] = useState<MediaDeviceInfo[]>([]);
  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedAudioId, setSelectedAudioId] = useState('');
  const [selectedVideoId, setSelectedVideoId] = useState('');

  const peerUserIdRef = useRef<string | null>(null);
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const screenVideoRef = useRef<HTMLVideoElement>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const activeTabRef = useRef(activeTab);
  const isSidebarOpenRef = useRef(isSidebarOpen);

  useEffect(() => {
    activeTabRef.current = activeTab;
    isSidebarOpenRef.current = isSidebarOpen;
    if (isSidebarOpen && activeTab === 'chat') {
      setUnreadCount(0);
    }
  }, [activeTab, isSidebarOpen]);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  useEffect(() => {
    const syncModels = () => {
      roomService
        .getInstalledModels()
        .then((ids) => {
          setInstalledModels(ids);
          setSelectedModelId((prev) => (ids.includes(prev) ? prev : ids[0]));
        })
        .catch(() => {});
    };
    window.addEventListener('vidsync-models-updated', syncModels);
    window.addEventListener('storage', syncModels);
    return () => {
      window.removeEventListener('vidsync-models-updated', syncModels);
      window.removeEventListener('storage', syncModels);
    };
  }, []);

  useEffect(() => {
    if (navigator.mediaDevices?.enumerateDevices) {
      navigator.mediaDevices
        .enumerateDevices()
        .then((devices) => {
          const mics = devices.filter((d) => d.kind === 'audioinput');
          const cams = devices.filter((d) => d.kind === 'videoinput');
          setAudioDevices(mics);
          setVideoDevices(cams);
          if (mics[0]?.deviceId) setSelectedAudioId(mics[0].deviceId);
          if (cams[0]?.deviceId) setSelectedVideoId(cams[0].deviceId);
        })
        .catch(() => {});
    }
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
    if (!isCallActive || isScreenSharing) return;
    const localStream = webRtcService.getLocalStream();
    if (localVideoRef.current && localStream && localStream.getVideoTracks().length > 0) {
      if (localVideoRef.current.srcObject !== localStream) {
        localVideoRef.current.srcObject = localStream;
      }
      localVideoRef.current.play().catch(() => {});
      setHasLocalVideo(true);
    } else {
      setHasLocalVideo(false);
    }

    const remoteStream = webRtcService.getPrimaryRemoteStream();
    if (remoteVideoRef.current && remoteStream && remoteStream.getTracks().length > 0) {
      if (remoteVideoRef.current.srcObject !== remoteStream) {
        remoteVideoRef.current.srcObject = remoteStream;
      }
      remoteVideoRef.current.play().catch(() => {});
      setHasRemoteVideo(remoteStream.getVideoTracks().length > 0);
    }
  }, [isCallActive, viewMode, isScreenSharing]);

  const stopScreenShare = useCallback(() => {
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
    }
    if (screenVideoRef.current) {
      screenVideoRef.current.srcObject = null;
    }
    const cameraTrack = webRtcService.getLocalStream()?.getVideoTracks()[0] ?? null;
    void webRtcService.replaceVideoTrack(cameraTrack).catch(() => {});
    setIsScreenSharing(false);
  }, []);

  const handleHangUp = useCallback(
    (showRecap = false) => {
      if (showRecap) {
        const modelName =
          AI_MODELS.find((m) => m.id === selectedModelId)?.name ?? selectedModelId;
        setPostMeetingSummary({
          durationSeconds: callSeconds,
          modelName,
          participantCount: participants.length,
          transcriptCount: transcripts.length,
        });
      }
      stopScreenShare();
      transcriptionService.stopRecording();
      setIsTranscriptionActive(false);
      webRtcService.closeConnection();
      if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
      if (localVideoRef.current) localVideoRef.current.srcObject = null;
      setIsCallActive(false);
      setHasRemoteVideo(false);
      setHasLocalVideo(false);
      setIsHandRaised(false);
      peerUserIdRef.current = null;
      setIsAudioEnabled(true);
      setIsVideoEnabled(true);
    },
    [callSeconds, participants.length, selectedModelId, stopScreenShare, transcripts.length]
  );

  const setupWebRTCConnection = useCallback(
    async (targetUserId: string, isInitiator: boolean, targetName?: string) => {
      if (!targetUserId) return;
      try {
        setPostMeetingSummary(null);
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
        handleHangUp(false);
      }
    },
    [handleHangUp, showToast]
  );

  const handleHangUpRef = useRef(handleHangUp);
  handleHangUpRef.current = handleHangUp;
  const setupWebRTCRef = useRef(setupWebRTCConnection);
  setupWebRTCRef.current = setupWebRTCConnection;
  const showToastRef = useRef(showToast);
  showToastRef.current = showToast;
  const stopScreenShareRef = useRef(stopScreenShare);
  stopScreenShareRef.current = stopScreenShare;

  const userId = user?.id;
  const userFirstName = user?.firstName;

  useEffect(() => {
    if (!roomId || !userId || !token) return;
    let isComponentMounted = true;

    const onExistingParticipants = (existingUsers: Participant[]) => {
      if (isComponentMounted) {
        setParticipants([
          { id: userId, firstName: userFirstName || 'You' },
          ...existingUsers.filter((p) => p.id !== userId),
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
          showToastRef.current('The participant left the meeting.');
          handleHangUpRef.current(true);
        }
      }
    };
    const onReceiveMessage = (receivedMessage: ChatMessage) => {
      if (!isComponentMounted) return;
      setMessages((prev) => [...prev, receivedMessage]);
      if (!isSidebarOpenRef.current || activeTabRef.current !== 'chat') {
        setUnreadCount((prev) => prev + 1);
      }
    };
    const onHandStateChanged = (participantId: string, isRaised: boolean) => {
      if (!isComponentMounted) return;
      setRaisedHands((prev) => ({ ...prev, [participantId]: isRaised }));
      if (participantId !== userId && isRaised) {
        showToastRef.current('Bir katılımcı el kaldırdı ✋');
      }
    };
    const onReceiveReaction = (_senderId: string, emoji: string) => {
      if (!isComponentMounted) return;
      const id = Date.now() + Math.random();
      const left = 25 + Math.random() * 50;
      setReactions((prev) => [...prev, { id, emoji, left }]);
      window.setTimeout(() => {
        setReactions((prev) => prev.filter((r) => r.id !== id));
      }, 2200);
    };
    const onReceiveTranscript = (text: string, isFinal: boolean, speakerInfo: SpeakerInfo) => {
      if (!isComponentMounted || !text.trim()) return;
      const speakerName = speakerInfo.speakerName || 'Katılımcı';
      setActiveCaption({ speakerName, text, isInterim: !isFinal });
      if (captionTimerRef.current !== null) {
        window.clearTimeout(captionTimerRef.current);
      }
      captionTimerRef.current = window.setTimeout(() => {
        setActiveCaption(null);
      }, 6000);

      if (!isFinal) return;
      setTranscripts((prev) => [
        ...prev,
        {
          id: `${speakerInfo.speakerId}-${speakerInfo.spokenAt}-${Math.random()}`,
          speakerName,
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
        signalrService.on('handStateChanged', onHandStateChanged);
        signalrService.on('receiveReaction', onReceiveReaction);

        webRtcService.initializeSignaling(async (callerId: string) => {
          if (isComponentMounted && !peerUserIdRef.current) {
            await setupWebRTCRef.current(callerId, false);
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
      stopScreenShareRef.current();
      transcriptionService.stopRecording();
      webRtcService.closeConnection();
      signalrService.off('existingParticipants');
      signalrService.off('userJoined');
      signalrService.off('userLeft');
      signalrService.off('receiveMessage');
      signalrService.off('handStateChanged');
      signalrService.off('receiveReaction');
      webRtcService.cleanupSignaling();
      if (signalrService.isConnected()) {
        signalrService
          .invoke('leaveRoom', roomId)
          .catch(() => {})
          .finally(() => {
            signalrService.disconnect().catch(() => {});
          });
      } else {
        signalrService.disconnect().catch(() => {});
      }

      transcriptionService.offReceiveTranscript();
      transcriptionService
        .leaveSession(roomId)
        .catch(() => {})
        .finally(() => {
          transcriptionService.disconnect().catch(() => {});
        });
    };
  }, [roomId, userId, userFirstName, token]);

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

  const handleToggleAudio = useCallback(() => {
    const next = !isAudioEnabled;
    webRtcService.toggleAudio(next);
    setIsAudioEnabled(next);
  }, [isAudioEnabled]);

  const handleToggleVideo = useCallback(async () => {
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
  }, [hasLocalVideo, isVideoEnabled, showToast]);

  const handleToggleScreenShare = async () => {
    if (isScreenSharing) {
      stopScreenShare();
      showToast('Ekran paylaşımı durduruldu.');
      return;
    }
    if (!navigator.mediaDevices?.getDisplayMedia) {
      showToast('Bu tarayıcı ekran paylaşımını desteklemiyor.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true });
      screenStreamRef.current = stream;
      setIsScreenSharing(true);
      setViewMode('speaker');
      const [track] = stream.getVideoTracks();
      if (track) {
        await webRtcService.replaceVideoTrack(track);
        track.onended = () => {
          stopScreenShare();
        };
      }
      setTimeout(() => {
        if (screenVideoRef.current) {
          screenVideoRef.current.srcObject = stream;
          screenVideoRef.current.play().catch(() => {});
        }
      }, 50);
    } catch {
      showToast('Ekran paylaşımı iptal edildi.');
    }
  };

  useEffect(() => {
    if (!isCallActive || !roomId) return;
    const stream = webRtcService.getLocalStream() ?? new MediaStream();
    transcriptionService.startRecording(roomId, stream, captionLanguage, (interimText) => {
      if (!interimText) return;
      setActiveCaption({
        speakerName: userFirstName || 'Siz',
        text: interimText,
        isInterim: true,
      });
      if (captionTimerRef.current !== null) {
        window.clearTimeout(captionTimerRef.current);
      }
      captionTimerRef.current = window.setTimeout(() => {
        setActiveCaption(null);
      }, 5000);
    });
  }, [isCallActive, roomId, captionLanguage, userFirstName]);

  const handleToggleTranscription = useCallback(() => {
    if (!roomId) return;
    if (isTranscriptionActive) {
      setIsTranscriptionActive(false);
      setActiveCaption(null);
      showToast('Canlı altyazı gizlendi (arka planda özet için kayıt devam ediyor).');
    } else {
      const localStream = webRtcService.getLocalStream() ?? new MediaStream();
      transcriptionService.startRecording(roomId, localStream, captionLanguage, (interimText) => {
        if (!interimText) return;
        setActiveCaption({
          speakerName: user?.firstName || 'Siz',
          text: interimText,
          isInterim: true,
        });
        if (captionTimerRef.current !== null) {
          window.clearTimeout(captionTimerRef.current);
        }
        captionTimerRef.current = window.setTimeout(() => {
          setActiveCaption(null);
        }, 5000);
      });
      setIsTranscriptionActive(true);
      showToast(`Canlı altyazı açıldı (${captionLanguage === 'tr-TR' ? 'TR' : 'EN'}).`);
    }
  }, [captionLanguage, isTranscriptionActive, roomId, showToast, user?.firstName]);

  const handleToggleHand = useCallback(() => {
    setIsHandRaised((prev) => {
      const next = !prev;
      if (user?.id) {
        setRaisedHands((hands) => ({ ...hands, [user.id]: next }));
      }
      if (signalrService.isConnected()) {
        signalrService.invoke('toggleHand', next).catch(() => {});
      }
      showToast(next ? 'Eliniz kaldırıldı.' : 'Eliniz indirildi.');
      return next;
    });
  }, [showToast, user?.id]);

  const triggerReaction = (emoji: string) => {
    const id = Date.now() + Math.random();
    const left = 25 + Math.random() * 50;
    setReactions((prev) => [...prev, { id, emoji, left }]);
    setIsReactionMenuOpen(false);
    if (signalrService.isConnected()) {
      signalrService.invoke('sendReaction', emoji).catch(() => {});
    }
    setTimeout(() => {
      setReactions((prev) => prev.filter((r) => r.id !== id));
    }, 2200);
  };

  useEffect(() => {
    if (!isCallActive) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const key = e.key.toLowerCase();
      if (key === 'm') handleToggleAudio();
      if (key === 'v') void handleToggleVideo();
      if (key === 'c') handleToggleTranscription();
      if (key === 'h') handleToggleHand();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleToggleAudio, handleToggleHand, handleToggleTranscription, handleToggleVideo, isCallActive]);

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
      showToast(`AI özeti (${modelName}) oluşturuldu ve katılımcılara gönderildi.`);
    } catch (err) {
      console.error('Summary sending error:', err);
      showToast(err instanceof Error ? err.message : 'Özet gönderilemedi.');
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

  const handleCopyTranscripts = async () => {
    if (transcripts.length === 0) {
      showToast('Kopyalanacak transkript bulunmuyor.');
      return;
    }
    const text = transcripts.map((t) => `[${t.speakerName}]: ${t.text}`).join('\n');
    try {
      await navigator.clipboard.writeText(text);
      showToast('Toplantı notları panoya kopyalandı.');
    } catch {
      // ignore
    }
  };

  if (isLoading) {
    return (
      <div className="room-loading-screen">
        <div className="skype-spinner" />
        <p>Toplantı stüdyosuna bağlanılıyor...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="room-loading-screen">
        <h2>Odaya bağlanılamadı</h2>
        <p>{error}</p>
        <button className="lobby-start-btn" onClick={() => navigate('/dashboard')}>
          <ArrowLeft size={16} /> Dashboard&apos;a Dön
        </button>
      </div>
    );
  }

  const availableModels = AI_MODELS.filter((m) => installedModels.includes(m.id));
  const selectedModel =
    availableModels.find((m) => m.id === selectedModelId) ?? availableModels[0] ?? AI_MODELS[0];
  const recommendation = serverStats ? getRecommendedModel(serverStats.overallLoad, installedModels) : null;

  return (
    <div className={`room-page-layout ${isSidebarOpen ? 'sidebar-open' : 'sidebar-closed'}`}>
      <main className="main-content-area">
        <header className="room-topbar">
          <div className="topbar-left">
            <button
              className="topbar-back-btn"
              onClick={() => navigate('/dashboard')}
              title="Dashboard'a Dön"
            >
              <ArrowLeft size={18} />
            </button>
            <div className="topbar-title-group">
              <h1>{roomName}</h1>
              <div className="topbar-badges">
                <span className="topbar-pill">
                  <Users size={13} /> {participants.length} kişi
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
            {isCallActive && (
              <button
                type="button"
                className="topbar-action-btn"
                onClick={() => setViewMode((v) => (v === 'speaker' ? 'grid' : 'speaker'))}
                title={viewMode === 'speaker' ? 'Galeri Görünümüne Geç' : 'Konuşmacı Görünümüne Geç'}
              >
                {viewMode === 'speaker' ? <LayoutGrid size={15} /> : <Maximize2 size={15} />}
                <span>{viewMode === 'speaker' ? 'Galeri' : 'Odak'}</span>
              </button>
            )}

            <div className="model-selector-wrap">
              <button
                type="button"
                className="topbar-action-btn model-selector-btn"
                onClick={() => setIsModelMenuOpen((prev) => !prev)}
                title="On-Premise AI Model Seçimi"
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
                            showToast(`AI modeli ${model.name} olarak değiştirildi.`);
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
              <span>{copiedInvite ? 'Kopyalandı' : 'Davet'}</span>
            </button>
            <button
              className="topbar-action-btn"
              onClick={() => setIsSidebarOpen((prev) => !prev)}
              title={isSidebarOpen ? 'Yan paneli gizle' : 'Yan paneli göster'}
            >
              {isSidebarOpen ? <PanelRightClose size={16} /> : <PanelRightOpen size={16} />}
            </button>
          </div>
        </header>

        {toastMessage && <div className="room-toast">{toastMessage}</div>}

        <div className="video-player-wrapper">
          {reactions.map((r) => (
            <span key={r.id} className="floating-reaction" style={{ left: `${r.left}%` }}>
              {r.emoji}
            </span>
          ))}

          {isCallActive && isScreenSharing && (
            <div className="screen-share-stage">
              <video ref={screenVideoRef} className="screen-share-video" autoPlay playsInline />
              <div className="screen-share-banner">
                <span>Ekranınızı paylaşıyorsunuz</span>
                <button type="button" onClick={stopScreenShare}>
                  Paylaşımı Durdur
                </button>
              </div>
            </div>
          )}

          {isCallActive && !isScreenSharing && viewMode === 'grid' && (
            <div className="gallery-grid">
              {participants.map((p) => {
                const isMe = p.id === user?.id;
                return (
                  <div key={p.id} className="gallery-tile">
                    {isMe && hasLocalVideo && isVideoEnabled ? (
                      <video ref={localVideoRef} className="gallery-video" autoPlay playsInline muted />
                    ) : (
                      <div className="gallery-avatar-circle">{p.firstName.charAt(0).toUpperCase()}</div>
                    )}
                    <div className="gallery-tile-label">
                      <span>{p.firstName}{isMe ? ' (Siz)' : ''}</span>
                      {isMe && !isAudioEnabled && <MicOff size={13} className="muted-icon" />}
                      {(isMe ? isHandRaised : raisedHands[p.id]) && <span className="hand-badge">✋</span>}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {(!isCallActive || (!isScreenSharing && viewMode === 'speaker')) && (
            <>
              <video ref={remoteVideoRef} className="remote-video" autoPlay playsInline />

              {isCallActive && !hasRemoteVideo && (
                <div className="remote-avatar-stage">
                  <div className="skype-ring">
                    <div className="skype-avatar-lg">
                      {activePeerName.charAt(0).toUpperCase()}
                    </div>
                  </div>
                  <h2>{activePeerName}</h2>
                  <p>Bağlandı · HD Ses &amp; SignalR</p>
                  {isHandRaised && <span className="stage-hand-pill">✋ Eliniz havada</span>}
                  {peerUserIdRef.current && raisedHands[peerUserIdRef.current] && (
                    <span className="stage-hand-pill">✋ {activePeerName} el kaldırdı</span>
                  )}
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
                    <span>Siz</span>
                    {!isAudioEnabled && <MicOff size={12} className="muted-icon" />}
                  </div>
                </div>
              )}
            </>
          )}

          {!isCallActive && postMeetingSummary && (
            <div className="video-placeholder">
              <div className="lobby-card recap-card">
                <span className="recap-eyebrow">Toplantı Özeti</span>
                <h2>{roomName} tamamlandı</h2>
                <div className="recap-stats">
                  <div>
                    <strong>{formatDuration(postMeetingSummary.durationSeconds)}</strong>
                    <span>Süre</span>
                  </div>
                  <div>
                    <strong>{postMeetingSummary.participantCount}</strong>
                    <span>Katılımcı</span>
                  </div>
                  <div>
                    <strong>{postMeetingSummary.transcriptCount}</strong>
                    <span>AI Notu</span>
                  </div>
                </div>
                <p className="recap-model-info">Aktif AI Modeli: {postMeetingSummary.modelName}</p>
                <div className="recap-actions">
                  <button type="button" className="recap-btn" onClick={handleCopyTranscripts}>
                    <Copy size={15} /> Notları Kopyala
                  </button>
                  <button type="button" className="recap-btn" onClick={handleSendSummary}>
                    <FileText size={15} /> AI Özeti Gönder
                  </button>
                </div>
                <div className="recap-footer-btns">
                  <button type="button" className="lobby-start-btn" onClick={handleQuickStartCall}>
                    <RotateCcw size={16} /> Tekrar Katıl
                  </button>
                  <button
                    type="button"
                    className="recap-secondary-btn"
                    onClick={() => navigate('/dashboard')}
                  >
                    Dashboard&apos;a Dön
                  </button>
                </div>
              </div>
            </div>
          )}

          {!isCallActive && !postMeetingSummary && (
            <div className="video-placeholder">
              <div className="lobby-card">
                <div className="lobby-avatars">
                  {participants.slice(0, 4).map((p) => (
                    <span key={p.id} className="lobby-avatar" title={p.firstName}>
                      {p.firstName.charAt(0).toUpperCase()}
                    </span>
                  ))}
                </div>
                <h2>{roomName}</h2>
                <p>
                  {participants.length > 1
                    ? `Odada ${participants.length - 1} diğer katılımcı var. Hazır olduğunuzda görüşmeyi başlatın.`
                    : 'Davet linkini paylaşın veya görüşmeyi başlatın.'}
                </p>

                <div className="prejoin-toggles">
                  <button
                    type="button"
                    className={`prejoin-toggle-btn ${!isAudioEnabled ? 'off' : ''}`}
                    onClick={() => setIsAudioEnabled((v) => !v)}
                  >
                    {isAudioEnabled ? <Mic size={16} /> : <MicOff size={16} />}
                    <span>{isAudioEnabled ? 'Mikrofon Açık' : 'Mikrofon Kapalı'}</span>
                  </button>
                  <button
                    type="button"
                    className={`prejoin-toggle-btn ${!isVideoEnabled ? 'off' : ''}`}
                    onClick={() => setIsVideoEnabled((v) => !v)}
                  >
                    {isVideoEnabled ? <Video size={16} /> : <VideoOff size={16} />}
                    <span>{isVideoEnabled ? 'Kamera Açık' : 'Kamera Kapalı'}</span>
                  </button>
                </div>

                {(audioDevices.length > 0 || videoDevices.length > 0) && (
                  <div className="prejoin-devices">
                    {audioDevices.length > 0 && (
                      <select
                        value={selectedAudioId}
                        onChange={(e) => setSelectedAudioId(e.target.value)}
                        aria-label="Mikrofon seçimi"
                      >
                        {audioDevices.map((d, idx) => (
                          <option key={d.deviceId || idx} value={d.deviceId}>
                            {d.label || `Mikrofon ${idx + 1}`}
                          </option>
                        ))}
                      </select>
                    )}
                    {videoDevices.length > 0 && (
                      <select
                        value={selectedVideoId}
                        onChange={(e) => setSelectedVideoId(e.target.value)}
                        aria-label="Kamera seçimi"
                      >
                        {videoDevices.map((d, idx) => (
                          <option key={d.deviceId || idx} value={d.deviceId}>
                            {d.label || `Kamera ${idx + 1}`}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                )}

                <button className="lobby-start-btn" onClick={handleQuickStartCall}>
                  <PhoneCall size={18} />
                  <span>Görüşmeyi Başlat</span>
                </button>
              </div>
            </div>
          )}

          {isCallActive && isTranscriptionActive && activeCaption && (
            <div className="live-caption-banner" role="status" aria-live="polite">
              <span className="caption-speaker">{activeCaption.speakerName}:</span>{' '}
              <span className="caption-text">{activeCaption.text}</span>
            </div>
          )}
        </div>

        {isCallActive && (
          <div className="room-controls">
            <button
              className={`control-btn ${!isAudioEnabled ? 'is-off' : ''}`}
              onClick={handleToggleAudio}
              title={isAudioEnabled ? 'Mikrofonu Kapat (M)' : 'Mikrofonu Aç (M)'}
            >
              {isAudioEnabled ? <Mic size={20} /> : <MicOff size={20} />}
              <span>{isAudioEnabled ? 'Sessize Al' : 'Sesi Aç'}</span>
            </button>

            <button
              className={`control-btn ${!isVideoEnabled ? 'is-off' : ''}`}
              onClick={() => void handleToggleVideo()}
              title={isVideoEnabled ? 'Kamerayı Kapat (V)' : 'Kamerayı Aç (V)'}
            >
              {isVideoEnabled ? <Video size={20} /> : <VideoOff size={20} />}
              <span>{isVideoEnabled ? 'Kamera' : 'Kamerayı Aç'}</span>
            </button>

            <button
              className={`control-btn ${isScreenSharing ? 'is-active' : ''}`}
              onClick={() => void handleToggleScreenShare()}
              title={isScreenSharing ? 'Ekran Paylaşımını Durdur' : 'Ekran Paylaş'}
            >
              {isScreenSharing ? <MonitorOff size={20} /> : <MonitorUp size={20} />}
              <span>{isScreenSharing ? 'Durdur' : 'Ekran'}</span>
            </button>

            <button
              className={`control-btn ${isHandRaised ? 'is-active' : ''}`}
              onClick={handleToggleHand}
              title="El Kaldır (H)"
            >
              <Hand size={20} />
              <span>{isHandRaised ? 'İndir' : 'El Kaldır'}</span>
            </button>

            <div className="reaction-wrap">
              <button
                className="control-btn"
                onClick={() => setIsReactionMenuOpen((prev) => !prev)}
                title="Tepki Gönder"
              >
                <Smile size={20} />
                <span>Tepki</span>
              </button>
              {isReactionMenuOpen && (
                <div className="reaction-popover">
                  {REACTION_EMOJIS.map((emoji) => (
                    <button key={emoji} type="button" onClick={() => triggerReaction(emoji)}>
                      {emoji}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              className={`control-btn ${isTranscriptionActive ? 'is-active' : ''}`}
              onClick={handleToggleTranscription}
              title={isTranscriptionActive ? 'Altyazıyı Durdur (C)' : 'Canlı AI Altyazı (C)'}
            >
              <Captions size={20} />
              <span>{isTranscriptionActive ? 'Altyazı Açık' : 'Altyazılar'}</span>
            </button>

            <button
              className="control-btn"
              onClick={() => {
                setIsSidebarOpen(true);
                setActiveTab('chat');
                setUnreadCount(0);
              }}
              title="Sohbeti Aç"
            >
              <div className="icon-badge-wrap">
                <MessageSquare size={20} />
                {unreadCount > 0 && <span className="unread-badge">{unreadCount}</span>}
              </div>
              <span>Sohbet</span>
            </button>

            <button
              className="control-btn"
              onClick={handleSendSummary}
              disabled={isSummarizing}
              title="AI Toplantı Özeti Oluştur ve Gönder"
            >
              <FileText size={20} />
              <span>{isSummarizing ? 'Gönderiliyor' : 'AI Özeti'}</span>
            </button>

            <button className="control-btn hang-up" onClick={() => handleHangUp(true)} title="Görüşmeden Ayrıl">
              <PhoneOff size={20} />
              <span>Ayrıl</span>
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
            onClick={() => {
              setActiveTab('chat');
              setUnreadCount(0);
            }}
          >
            <MessageSquare size={15} />{' '}
            <span>
              Sohbet{unreadCount > 0 ? ` (${unreadCount})` : ''}
            </span>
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
              <div className="transcript-lang-bar">
                <span>Altyazı Dili:</span>
                <div className="lang-pills">
                  <button
                    type="button"
                    className={captionLanguage === 'tr-TR' ? 'active' : ''}
                    onClick={() => setCaptionLanguage('tr-TR')}
                  >
                    TR
                  </button>
                  <button
                    type="button"
                    className={captionLanguage === 'en-US' ? 'active' : ''}
                    onClick={() => setCaptionLanguage('en-US')}
                  >
                    EN
                  </button>
                </div>
              </div>
              {transcripts.length === 0 ? (
                <p className="transcripts-empty">
                  Henüz transkript yok. Görüşme sırasında <strong>Altyazılar</strong> butonuna basarak canlı AI dökümünü başlatabilirsiniz.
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
