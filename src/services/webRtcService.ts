import { signalrService } from './signalrService';
import { IS_MOCK_MODE } from './mockData';

interface PeerState {
  pc: RTCPeerConnection;
  remoteStream: MediaStream;
  iceCandidateQueue: RTCIceCandidateInit[];
  onStreamReceived: (stream: MediaStream) => void;
}

const peers = new Map<string, PeerState>();
let localStream: MediaStream | null = null;
let lastMediaError: string | null = null;

const ICE_SERVERS: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    {
      urls: 'turn:openrelay.metered.ca:80',
      username: 'openrelayproject',
      credential: 'openrelayproject',
    },
  ],
};

const serializeSdp = (description: RTCSessionDescriptionInit): string => {
  return JSON.stringify({ type: description.type, sdp: description.sdp });
};

const deserializeSdp = (sdpString: string): RTCSessionDescriptionInit => {
  const parsed = JSON.parse(sdpString);
  return { type: parsed.type as RTCSdpType, sdp: parsed.sdp };
};

const serializeIceCandidate = (candidate: RTCIceCandidate): string => {
  return JSON.stringify(candidate.toJSON());
};

const deserializeIceCandidate = (candidateString: string): RTCIceCandidateInit => {
  return JSON.parse(candidateString);
};

const getMediaErrorMessage = (error: unknown): string => {
  if (!navigator.mediaDevices?.getUserMedia) {
    return 'Tarayıcı kamera API’sine erişemedi (http://localhost:3000 veya HTTPS kullanın).';
  }
  if (error instanceof DOMException) {
    if (error.name === 'NotAllowedError' || error.name === 'PermissionDeniedError') {
      return 'Kamera izni reddedildi. Tarayıcı adres çubuğundan kamera izni verin.';
    }
    if (error.name === 'NotFoundError' || error.name === 'DevicesNotFoundError') {
      return 'Cihazda bağlı bir kamera bulunamadı.';
    }
    if (error.name === 'NotReadableError' || error.name === 'TrackStartError') {
      return 'Kamera başka bir uygulama tarafından kullanılıyor.';
    }
  }
  return 'Kamera başlatılamadı.';
};

const startLocalStream = async (): Promise<MediaStream> => {
  lastMediaError = null;
  if (!navigator.mediaDevices?.getUserMedia) {
    lastMediaError = getMediaErrorMessage(null);
    if (IS_MOCK_MODE) {
      localStream = new MediaStream();
      return localStream;
    }
    throw new Error(lastMediaError);
  }
  try {
    if (localStream && localStream.active && localStream.getVideoTracks().length > 0) {
      return localStream;
    }
    localStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
    return localStream;
  } catch (error) {
    if (IS_MOCK_MODE) {
      try {
        localStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        return localStream;
      } catch (videoError) {
        lastMediaError = getMediaErrorMessage(videoError);
        localStream = new MediaStream();
        return localStream;
      }
    }
    lastMediaError = getMediaErrorMessage(error);
    throw new Error(lastMediaError);
  }
};

const getLastMediaError = (): string | null => lastMediaError;

const closePeerConnection = (targetUserId: string) => {
  const peer = peers.get(targetUserId);
  if (!peer) return;

  peer.pc.ontrack = null;
  peer.pc.onicecandidate = null;
  peer.pc.onconnectionstatechange = null;
  peer.pc.getTransceivers().forEach(transceiver => transceiver.stop());
  peer.pc.close();
  peer.remoteStream.getTracks().forEach(track => track.stop());
  peers.delete(targetUserId);
};

const createPeerConnection = (onStreamReceived: (stream: MediaStream) => void, targetUserId: string) => {
  if (!targetUserId) {
    console.error("Target user ID is undefined for peer connection.");
    return;
  }
  if (peers.has(targetUserId)) {
    closePeerConnection(targetUserId);
  }

  const pc = new RTCPeerConnection(ICE_SERVERS);
  const remoteStream = new MediaStream();
  const peerState: PeerState = {
    pc,
    remoteStream,
    iceCandidateQueue: [],
    onStreamReceived,
  };
  peers.set(targetUserId, peerState);

  pc.ontrack = (event) => {
    const stream = event.streams[0];
    if (stream) {
      stream.getTracks().forEach(track => {
        if (!remoteStream.getTracks().some(t => t.id === track.id)) {
          remoteStream.addTrack(track);
        }
      });
    } else if (event.track) {
      remoteStream.addTrack(event.track);
    }
    peerState.onStreamReceived(remoteStream);
  };

  pc.onicecandidate = (event) => {
    if (event.candidate) {
      const serializedCandidate = serializeIceCandidate(event.candidate);
      signalrService.invoke('sendIceCandidate', targetUserId, serializedCandidate).catch(error => {
        console.error("Error sending ICE candidate:", error);
      });
    }
  };

  pc.onconnectionstatechange = () => {
    if (pc.connectionState === 'failed') {
      pc.restartIce();
    }
  };

  if (localStream) {
    localStream.getTracks().forEach(track => {
      pc.addTrack(track, localStream!);
    });
    if (localStream.getVideoTracks().length === 0) {
      pc.addTransceiver('video', { direction: 'sendrecv' });
    }
  } else {
    pc.addTransceiver('video', { direction: 'sendrecv' });
  }
};

const createOffer = async (targetUserId: string) => {
  const peer = peers.get(targetUserId);
  if (!peer || !targetUserId) return;
  try {
    const offer = await peer.pc.createOffer({ offerToReceiveAudio: true, offerToReceiveVideo: true });
    await peer.pc.setLocalDescription(offer);
    const serializedOffer = serializeSdp(offer);
    await signalrService.invoke('sendOffer', targetUserId, serializedOffer);
  } catch (error) {
    console.error("Error creating offer:", error);
  }
};

const processIceCandidateQueue = async (peer: PeerState) => {
  if (!peer.pc.remoteDescription) return;
  while (peer.iceCandidateQueue.length > 0) {
    const candidate = peer.iceCandidateQueue.shift()!;
    try {
      await peer.pc.addIceCandidate(new RTCIceCandidate(candidate));
    } catch (error) {
      console.error("Error adding queued ICE candidate:", error);
    }
  }
};

const handleReceivedOffer = async (callerId: string, serializedOffer: string) => {
  const peer = peers.get(callerId);
  if (!peer || !callerId || !serializedOffer) return;
  try {
    const offer = deserializeSdp(serializedOffer);
    await peer.pc.setRemoteDescription(new RTCSessionDescription(offer));
    const answer = await peer.pc.createAnswer();
    await peer.pc.setLocalDescription(answer);
    const serializedAnswer = serializeSdp(answer);
    await signalrService.invoke('sendAnswer', callerId, serializedAnswer);
    await processIceCandidateQueue(peer);
  } catch (error) {
    console.error("Error handling received offer:", error);
  }
};

const handleReceivedAnswer = async (callerId: string, serializedAnswer: string) => {
  const peer = peers.get(callerId);
  if (!peer || !serializedAnswer) return;
  try {
    const answer = deserializeSdp(serializedAnswer);
    await peer.pc.setRemoteDescription(new RTCSessionDescription(answer));
    await processIceCandidateQueue(peer);
  } catch (error) {
    console.error("Error handling received answer:", error);
  }
};

const handleReceivedIceCandidate = async (callerId: string, candidateString: string) => {
  const peer = peers.get(callerId);
  if (!peer) return;
  try {
    const candidate = deserializeIceCandidate(candidateString);
    if (!peer.pc.remoteDescription) {
      peer.iceCandidateQueue.push(candidate);
      return;
    }
    await peer.pc.addIceCandidate(new RTCIceCandidate(candidate));
  } catch (error) {
    console.error("Error adding ICE candidate:", error);
  }
};

const cleanupSignaling = () => {
  signalrService.off('receiveOffer');
  signalrService.off('receiveAnswer');
  signalrService.off('receiveIceCandidate');
};

const initializeSignaling = (createPeerConnectionForOffer: (callerId: string) => Promise<void>) => {
  cleanupSignaling();
  signalrService.on('receiveOffer', async (callerId: string, serializedOffer: string) => {
    await createPeerConnectionForOffer(callerId);
    await handleReceivedOffer(callerId, serializedOffer);
  });
  signalrService.on('receiveAnswer', (callerId: string, serializedAnswer: string) => {
    void handleReceivedAnswer(callerId, serializedAnswer);
  });
  signalrService.on('receiveIceCandidate', (callerId: string, candidateString: string) => {
    void handleReceivedIceCandidate(callerId, candidateString);
  });
};

const closeConnection = () => {
  for (const peerId of Array.from(peers.keys())) {
    closePeerConnection(peerId);
  }
  if (localStream) {
    localStream.getTracks().forEach(track => track.stop());
    localStream = null;
  }
};

const replaceVideoTrack = async (newTrack: MediaStreamTrack | null): Promise<void> => {
  for (const peer of peers.values()) {
    const sender =
      peer.pc.getSenders().find((s) => s.track?.kind === 'video') ??
      peer.pc.getTransceivers().find((t) => t.receiver.track?.kind === 'video')?.sender;
    if (sender) {
      await sender.replaceTrack(newTrack);
    }
  }
};

const getLocalStream = (): MediaStream | null => localStream;

const getPrimaryRemoteStream = (): MediaStream | null => {
  for (const peer of peers.values()) {
    if (peer.remoteStream && peer.remoteStream.getTracks().length > 0) {
      return peer.remoteStream;
    }
  }
  return null;
};

const toggleAudio = (enabled: boolean) => {
  if (localStream) {
    localStream.getAudioTracks().forEach(track => { track.enabled = enabled; });
  }
};

const toggleVideo = (enabled: boolean) => {
  if (localStream) {
    localStream.getVideoTracks().forEach(track => { track.enabled = enabled; });
  }
};

export const webRtcService = {
  startLocalStream,
  getLocalStream,
  getPrimaryRemoteStream,
  getLastMediaError,
  createPeerConnection,
  createOffer,
  initializeSignaling,
  cleanupSignaling,
  closePeerConnection,
  closeConnection,
  toggleAudio,
  toggleVideo,
  replaceVideoTrack,
};
