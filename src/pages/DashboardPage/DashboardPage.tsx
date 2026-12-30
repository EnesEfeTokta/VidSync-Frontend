import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { roomService } from '../../services/roomService';
import { AI_MODELS, getRecommendedModel } from '../../services/mockData';
import { useAuth } from '../../context/useAuth';
import type { AIModelOption, Room, ServerStats } from '../../types';
import {
  Plus,
  Video,
  ArrowRight,
  FileText,
  Link2,
  Check,
  Search,
  Sparkles,
  Calendar,
  LogIn,
  X,
  Server,
  Cpu,
  HardDrive,
  Activity,
  Power,
  Trash2,
  Download,
  CheckCircle2,
  Loader2,
  Star,
  Zap,
} from 'lucide-react';
import './DashboardPageStyles.css';

const QUICK_ROOM_PRESETS = ['Daily Standup', 'Client Sync', 'Design Review', 'Sprint Planning'];

const DashboardPage = () => {
  const navigate = useNavigate();
  const { user } = useAuth();

  const [rooms, setRooms] = useState<Room[]>([]);
  const [serverStats, setServerStats] = useState<ServerStats | null>(null);
  const [prevStats, setPrevStats] = useState<ServerStats | null>(null);
  const [installedModels, setInstalledModels] = useState<AIModelOption['id'][]>(['p3', 'gemma']);
  const [installingModelId, setInstallingModelId] = useState<AIModelOption['id'] | null>(null);
  const [pinnedRoomIds, setPinnedRoomIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('vidsync_pinned_rooms');
      return saved ? (JSON.parse(saved) as string[]) : [];
    } catch {
      return [];
    }
  });
  const [isLoadingRooms, setIsLoadingRooms] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [joinInput, setJoinInput] = useState('');
  const [copiedRoomId, setCopiedRoomId] = useState<string | null>(null);
  const [selectedSummaryRoom, setSelectedSummaryRoom] = useState<Room | null>(null);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [roomName, setRoomName] = useState('');
  const [expiresDate, setExpiresDate] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const loadDashboard = async () => {
      try {
        const [roomsData, statsData, installedData] = await Promise.all([
          roomService.getRooms(),
          roomService.getServerStats(),
          roomService.getInstalledModels(),
        ]);
        setRooms(roomsData);
        setServerStats(statsData);
        setInstalledModels(installedData);
      } catch (err) {
        console.error('Failed to load dashboard data:', err);
      } finally {
        setIsLoadingRooms(false);
      }
    };
    loadDashboard();
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setServerStats((prev) => {
        if (!prev) return prev;
        setPrevStats(prev);
        return roomService.fluctuateServerStats(prev);
      });
    }, 2000);
    return () => clearInterval(timer);
  }, []);

  const filteredRooms = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = q
      ? rooms.filter((r) => r.name.toLowerCase().includes(q) || r.id.toLowerCase().includes(q))
      : rooms;
    return [...list].sort((a, b) => {
      const aPinned = pinnedRoomIds.includes(a.id) ? 1 : 0;
      const bPinned = pinnedRoomIds.includes(b.id) ? 1 : 0;
      return bPinned - aPinned;
    });
  }, [rooms, searchQuery, pinnedRoomIds]);

  const activeRoomsCount = useMemo(
    () => rooms.filter((r) => r.isActive !== false).length,
    [rooms]
  );

  const summaryCount = useMemo(
    () => rooms.filter((r) => Boolean(r.summary)).length,
    [rooms]
  );

  const recommendation = useMemo(
    () => (serverStats ? getRecommendedModel(serverStats.overallLoad, installedModels) : null),
    [serverStats, installedModels]
  );

  const handleJoinByCode = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = joinInput.trim();
    if (!raw) return;
    const match = raw.match(/\/rooms\/([^/?#]+)/i);
    const targetId = match ? match[1] : raw;
    navigate(`/rooms/${encodeURIComponent(targetId)}`);
  };

  const handleCopyInvite = async (roomId: string) => {
    const inviteUrl = `${window.location.origin}/rooms/${roomId}`;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopiedRoomId(roomId);
      setTimeout(() => setCopiedRoomId((prev) => (prev === roomId ? null : prev)), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleToggleRoomStatus = async (room: Room) => {
    const nextActive = room.isActive === false;
    try {
      const updated = await roomService.toggleRoomActive(room.id, nextActive);
      setRooms(updated);
    } catch (err) {
      console.error('Failed to update room status:', err);
    }
  };

  const handleDeleteRoom = async (roomId: string) => {
    try {
      const updated = await roomService.deleteRoom(roomId);
      setRooms(updated);
    } catch (err) {
      console.error('Failed to delete room:', err);
    }
  };

  const handleInstallModel = async (modelId: AIModelOption['id']) => {
    if (installingModelId) return;
    setInstallingModelId(modelId);
    try {
      const updated = await roomService.installModel(modelId);
      setInstalledModels(updated);
    } catch (err) {
      console.error('Failed to install model:', err);
    } finally {
      setInstallingModelId(null);
    }
  };

  const handleUninstallModel = async (modelId: AIModelOption['id']) => {
    try {
      const updated = await roomService.uninstallModel(modelId);
      setInstalledModels(updated);
    } catch (err) {
      console.error('Failed to uninstall model:', err);
    }
  };

  const renderTrend = (currentVal: number, prevVal?: number) => {
    if (prevVal === undefined || currentVal === prevVal) return null;
    const diff = currentVal - prevVal;
    return (
      <span className={`metric-trend ${diff > 0 ? 'up' : 'down'}`}>
        {diff > 0 ? `↑ +${diff}%` : `↓ ${diff}%`}
      </span>
    );
  };

  const handleTogglePin = (roomId: string) => {
    setPinnedRoomIds((prev) => {
      const next = prev.includes(roomId)
        ? prev.filter((id) => id !== roomId)
        : [roomId, ...prev];
      localStorage.setItem('vidsync_pinned_rooms', JSON.stringify(next));
      return next;
    });
  };

  const handleInstantMeeting = async () => {
    if (isCreating) return;
    setIsCreating(true);
    try {
      const timeLabel = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const newRoom = await roomService.createRoom({ name: `Instant Meeting (${timeLabel})` });
      navigator.clipboard?.writeText(`${window.location.origin}/rooms/${newRoom.id}`).catch(() => {});
      navigate(`/rooms/${newRoom.id}`);
    } catch (err) {
      console.error('Instant meeting failed:', err);
    } finally {
      setIsCreating(false);
    }
  };

  const handleCreateRoomSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsCreating(true);
    setError(null);

    try {
      const expiresAt = expiresDate
        ? new Date(`${expiresDate}T23:59:59Z`).toISOString()
        : null;
      const newRoom = await roomService.createRoom({
        name: roomName,
        ...(expiresAt ? { expiresAt } : {}),
      });
      navigate(`/rooms/${newRoom.id}`);
    } catch (err) {
      console.error('Error creating room:', err);
      setError('Failed to create room. Please check the room name or expiration date.');
    } finally {
      setIsCreating(false);
    }
  };

  const handleCancel = () => {
    setIsModalOpen(false);
    setRoomName('');
    setExpiresDate('');
    setError(null);
  };

  const getLoadLevelClass = (load: number) => {
    if (load >= 75) return 'load-high';
    if (load >= 45) return 'load-medium';
    return 'load-low';
  };

  return (
    <>
      <div className="dashboard-page-container">
        <section className="dashboard-hero">
          <div className="hero-text">
            <span className="hero-eyebrow">
              <Sparkles size={14} /> On-Premise AI Video Workspace
            </span>
            <h1>Welcome back, {user?.firstName || 'there'}</h1>
            <p>Start an instant meeting, join with a room code, or monitor your company cloud node.</p>

            <div className="hero-stats">
              <div className="stat-pill">
                <strong>{activeRoomsCount}</strong>
                <span>Active Rooms</span>
              </div>
              <div className="stat-pill">
                <strong>{summaryCount}</strong>
                <span>AI Summaries</span>
              </div>
              {serverStats && (
                <div className="stat-pill">
                  <strong>%{serverStats.overallLoad}</strong>
                  <span>Server Load</span>
                </div>
              )}
            </div>
          </div>

          <div className="hero-actions-card">
            <div className="hero-primary-buttons">
              <button className="create-room-btn" onClick={() => setIsModalOpen(true)}>
                <Plus size={18} />
                <span>Create Room</span>
              </button>
              <button
                className="instant-room-btn"
                onClick={handleInstantMeeting}
                disabled={isCreating}
                title="Create a room immediately and copy invite link"
              >
                <Zap size={17} />
                <span>Instant Meet</span>
              </button>
            </div>

            <div className="divider-label">
              <span>or join an existing room</span>
            </div>

            <form className="join-code-form" onSubmit={handleJoinByCode}>
              <div className="join-input-wrap">
                <LogIn size={16} className="join-input-icon" />
                <input
                  type="text"
                  placeholder="Enter Room ID or paste invite link..."
                  value={joinInput}
                  onChange={(e) => setJoinInput(e.target.value)}
                />
              </div>
              <button type="submit" className="join-submit-btn" disabled={!joinInput.trim()}>
                Join
              </button>
            </form>
          </div>
        </section>

        {serverStats && (
          <section className="server-telemetry-panel">
            <div className="telemetry-header">
              <div className="telemetry-title">
                <span className="telemetry-icon">
                  <Server size={18} />
                </span>
                <div>
                  <h3>
                    Company Private Cloud Telemetry{' '}
                    <span className="telemetry-live-badge">
                      <span className="live-pulse-dot" /> Live
                    </span>
                  </h3>
                  <p>{serverStats.nodeName} · Self-Hosted AI Appliance</p>
                </div>
              </div>
            </div>

            <div className="telemetry-grid">
              <div className="telemetry-metric">
                <div className="metric-label">
                  <span><Cpu size={14} /> CPU Usage</span>
                  <div className="metric-value-group">
                    {renderTrend(serverStats.cpuPercent, prevStats?.cpuPercent)}
                    <strong>{serverStats.cpuPercent}%</strong>
                  </div>
                </div>
                <div className="metric-bar">
                  <div
                    className={`metric-fill ${getLoadLevelClass(serverStats.cpuPercent)}`}
                    style={{ width: `${serverStats.cpuPercent}%` }}
                  />
                </div>
              </div>

              <div className="telemetry-metric">
                <div className="metric-label">
                  <span><Activity size={14} /> GPU / AI VRAM</span>
                  <div className="metric-value-group">
                    {renderTrend(serverStats.gpuPercent, prevStats?.gpuPercent)}
                    <strong>{serverStats.gpuPercent}%</strong>
                  </div>
                </div>
                <div className="metric-bar">
                  <div
                    className={`metric-fill ${getLoadLevelClass(serverStats.gpuPercent)}`}
                    style={{ width: `${serverStats.gpuPercent}%` }}
                  />
                </div>
              </div>

              <div className="telemetry-metric">
                <div className="metric-label">
                  <span><HardDrive size={14} /> Memory (RAM)</span>
                  <div className="metric-value-group">
                    {renderTrend(serverStats.ramPercent, prevStats?.ramPercent)}
                    <strong>{serverStats.ramPercent}%</strong>
                  </div>
                </div>
                <div className="metric-bar">
                  <div
                    className={`metric-fill ${getLoadLevelClass(serverStats.ramPercent)}`}
                    style={{ width: `${serverStats.ramPercent}%` }}
                  />
                </div>
              </div>

              <div className="telemetry-recommendation">
                <span className="rec-label">Recommended AI Model</span>
                <strong>{recommendation?.model.name}</strong>
                <p>{recommendation?.reason}</p>
              </div>
            </div>

            <div className="server-models-section">
              <div className="server-models-header">
                <h4>Sunucuya Kurulabilir AI Modelleri</h4>
                <span>{installedModels.length} / {AI_MODELS.length} model sunucuda kurulu</span>
              </div>
              <div className="server-models-grid">
                {AI_MODELS.map((model) => {
                  const isInstalled = installedModels.includes(model.id);
                  const isInstalling = installingModelId === model.id;
                  const isRecommended = recommendation?.model.id === model.id;

                  return (
                    <div
                      key={model.id}
                      className={`server-model-card ${isInstalled ? 'installed' : ''}`}
                    >
                      <div className="server-model-top">
                        <strong>{model.name}</strong>
                        {isRecommended && <span className="model-rec-tag">Önerilen</span>}
                      </div>
                      <div className="server-model-meta">
                        <span>{model.tierLabel}</span>
                        <span>·</span>
                        <span>{model.vramUsage}</span>
                      </div>
                      <div className="server-model-actions">
                        {isInstalled ? (
                          <>
                            <span className="installed-pill">
                              <CheckCircle2 size={14} /> Kurulu
                            </span>
                            {installedModels.length > 1 && (
                              <button
                                type="button"
                                className="uninstall-model-btn"
                                onClick={() => handleUninstallModel(model.id)}
                              >
                                Kaldır
                              </button>
                            )}
                          </>
                        ) : (
                          <button
                            type="button"
                            className="install-model-btn"
                            disabled={Boolean(installingModelId)}
                            onClick={() => handleInstallModel(model.id)}
                          >
                            {isInstalling ? (
                              <>
                                <Loader2 size={14} className="spin-icon" /> Kuruluyor...
                              </>
                            ) : (
                              <>
                                <Download size={14} /> Sunucuya Kur
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        <section className="dashboard-content">
          <div className="content-toolbar">
            <div>
              <h2>Your Meeting Rooms</h2>
              <p className="toolbar-sub">Manage, close, delete, or enter your Skype-style video rooms.</p>
            </div>
            <div className="search-box">
              <Search size={16} className="search-icon" />
              <input
                type="text"
                placeholder="Search rooms..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
          </div>

          {isLoadingRooms ? (
            <div className="no-rooms-placeholder">
              <p>Loading rooms...</p>
            </div>
          ) : filteredRooms.length === 0 ? (
            <div className="no-rooms-placeholder">
              <Video size={42} className="empty-icon" />
              <h3>{searchQuery ? 'No matching rooms found' : "You haven't created any rooms yet"}</h3>
              <p>
                {searchQuery
                  ? 'Try a different search term or create a new room.'
                  : 'Create your first room in seconds and invite participants.'}
              </p>
              {!searchQuery && (
                <button className="create-room-btn" onClick={() => setIsModalOpen(true)}>
                  <Plus size={16} /> Create New Room
                </button>
              )}
            </div>
          ) : (
            <div className="rooms-grid">
              {filteredRooms.map((room) => {
                const isClosed = room.isActive === false;
                return (
                  <article key={room.id} className={`room-card ${isClosed ? 'room-closed' : ''}`}>
                    <div className="room-card-top">
                      <span className={`room-status-badge ${isClosed ? 'closed' : ''}`}>
                        <span className="status-dot" />
                        {isClosed ? 'Closed' : 'Active'}
                      </span>

                      <div className="room-card-actions">
                        <button
                          type="button"
                          className={`icon-action-btn ${pinnedRoomIds.includes(room.id) ? 'pinned' : ''}`}
                          onClick={() => handleTogglePin(room.id)}
                          title={pinnedRoomIds.includes(room.id) ? 'Unpin Room' : 'Pin Room'}
                        >
                          <Star size={14} fill={pinnedRoomIds.includes(room.id) ? 'currentColor' : 'none'} />
                        </button>
                        <button
                          type="button"
                          className="copy-link-btn"
                          onClick={() => handleCopyInvite(room.id)}
                          title="Copy invite link"
                        >
                          {copiedRoomId === room.id ? <Check size={14} /> : <Link2 size={14} />}
                        </button>
                        <button
                          type="button"
                          className="icon-action-btn"
                          onClick={() => handleToggleRoomStatus(room)}
                          title={isClosed ? 'Reopen Room' : 'Close Room'}
                        >
                          <Power size={14} />
                        </button>
                        <button
                          type="button"
                          className="icon-action-btn danger"
                          onClick={() => handleDeleteRoom(room.id)}
                          title="Delete Room"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>

                    <div className="room-card-body">
                      <h3>{room.name}</h3>
                      <div className="room-meta">
                        {room.createdAt && (
                          <span>
                            <Calendar size={13} /> {new Date(room.createdAt).toLocaleDateString()}
                          </span>
                        )}
                        <span className="room-id-chip" title={room.id}>
                          ID: {room.id}
                        </span>
                      </div>

                      {room.summary && (
                        <button
                          type="button"
                          className="summary-preview-btn"
                          onClick={() => setSelectedSummaryRoom(room)}
                        >
                          <FileText size={14} />
                          <span>View AI Summary</span>
                        </button>
                      )}
                    </div>

                    <button
                      className="join-room-btn"
                      disabled={isClosed}
                      onClick={() => navigate(`/rooms/${room.id}`)}
                    >
                      <span>{isClosed ? 'Room Closed' : 'Join Room'}</span>
                      {!isClosed && <ArrowRight size={16} />}
                    </button>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {isModalOpen && (
        <div className="modal-overlay" onClick={handleCancel}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3>New Meeting Room</h3>
                <p className="modal-subtitle">Set up a room and jump straight in.</p>
              </div>
              <button className="close-button" onClick={handleCancel} aria-label="Close">
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleCreateRoomSubmit} className="modal-body">
              {error && <p className="error-message">{error}</p>}

              <div className="form-group">
                <label htmlFor="roomName">Room Name</label>
                <input
                  id="roomName"
                  type="text"
                  className="form-input"
                  value={roomName}
                  onChange={(e) => setRoomName(e.target.value)}
                  placeholder="e.g., Project Brainstorming"
                  required
                  disabled={isCreating}
                />
                <div className="preset-chips">
                  {QUICK_ROOM_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      className="preset-chip"
                      onClick={() => setRoomName(preset)}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <div className="form-group">
                <label htmlFor="expiresDate">Expiry Date (Optional)</label>
                <input
                  id="expiresDate"
                  type="date"
                  className="form-input"
                  value={expiresDate}
                  onChange={(e) => setExpiresDate(e.target.value)}
                  disabled={isCreating}
                />
              </div>

              <div className="modal-footer">
                <button
                  type="button"
                  className="btn secondary"
                  onClick={handleCancel}
                  disabled={isCreating}
                >
                  Cancel
                </button>
                <button type="submit" className="btn primary" disabled={isCreating}>
                  {isCreating ? 'Creating...' : 'Create & Join'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {selectedSummaryRoom && (
        <div className="modal-overlay" onClick={() => setSelectedSummaryRoom(null)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3>AI Meeting Summary</h3>
                <p className="modal-subtitle">{selectedSummaryRoom.name}</p>
              </div>
              <button
                className="close-button"
                onClick={() => setSelectedSummaryRoom(null)}
                aria-label="Close"
              >
                <X size={20} />
              </button>
            </div>
            <div className="summary-modal-body">
              <p>{selectedSummaryRoom.summary}</p>
            </div>
            <div className="modal-footer">
              <button
                type="button"
                className="btn primary"
                onClick={() => {
                  const id = selectedSummaryRoom.id;
                  setSelectedSummaryRoom(null);
                  navigate(`/rooms/${id}`);
                }}
              >
                Open Room
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default DashboardPage;
