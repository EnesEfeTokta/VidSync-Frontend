import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { roomService } from '../../services/roomService';
import type { Room } from '../../types/Room';
import { FaPlus, FaVideo, FaArrowRight, FaFileAlt } from 'react-icons/fa';

import './DashboardPageStyles.css';

const DashboardPage: React.FC = () => {
  const navigate = useNavigate();

  const [rooms, setRooms] = useState<Room[]>([]);
  const [isLoadingRooms, setIsLoadingRooms] = useState<boolean>(true);
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [roomName, setRoomName] = useState<string>('');
  const [expiresDate, setExpiresDate] = useState<string>('');

  const [isCreating, setIsCreating] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchRooms = async () => {
      try {
        const data = await roomService.getRooms();
        setRooms(data);
      } catch (err) {
        console.error("Failed to fetch rooms:", err);
      } finally {
        setIsLoadingRooms(false);
      }
    };
    fetchRooms();
  }, []);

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
      console.error("Error creating room:", err);
      setError("Failed to create room. Please check the room name or expiration date.");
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

  return (
    <>
      <div className="dashboard-page-container">
        <header className="dashboard-header">
          <div>
            <h1>Dashboard</h1>
            <p>Welcome! Manage your AI-powered video meeting rooms.</p>
          </div>
          <button className="create-room-btn" onClick={() => setIsModalOpen(true)}>
            <FaPlus /> Create New Room
          </button>
        </header>

        <main className="dashboard-content">
          <h2>My Rooms</h2>

          {isLoadingRooms ? (
            <div className="no-rooms-placeholder">
              <p>Loading rooms...</p>
            </div>
          ) : rooms.length === 0 ? (
            <div className="no-rooms-placeholder">
              <FaVideo size={40} style={{ marginBottom: '1rem' }} />
              <p>You haven't created any rooms yet.</p>
              <p>Click "Create New Room" to get started.</p>
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '1rem', marginTop: '1rem' }}>
              {rooms.map((room) => (
                <div
                  key={room.id}
                  style={{
                    border: '1px solid var(--border-color, #e2e8f0)',
                    borderRadius: '10px',
                    padding: '1.25rem',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: '0.75rem',
                    background: 'var(--card-bg, #ffffff)',
                  }}
                >
                  <div>
                    <h3 style={{ margin: '0 0 0.35rem 0', fontSize: '1.1rem' }}>{room.name}</h3>
                    {room.createdAt && (
                      <p style={{ margin: 0, fontSize: '0.85rem', opacity: 0.7 }}>
                        Created: {new Date(room.createdAt).toLocaleDateString()}
                      </p>
                    )}
                    {room.summary && (
                      <p style={{ margin: '0.5rem 0 0 0', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.35rem', color: '#10b981' }}>
                        <FaFileAlt /> AI Summary available
                      </p>
                    )}
                  </div>
                  <button
                    className="create-room-btn"
                    style={{ justifyContent: 'center' }}
                    onClick={() => navigate(`/rooms/${room.id}`)}
                  >
                    Join Room <FaArrowRight />
                  </button>
                </div>
              ))}
            </div>
          )}
        </main>
      </div>

      {isModalOpen && (
        <div className="modal-overlay" onClick={handleCancel}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>New Meeting Room</h3>
              <button className="close-button" onClick={handleCancel}>&times;</button>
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
                <button type="button" className="btn secondary" onClick={handleCancel} disabled={isCreating}>
                  Cancel
                </button>
                <button type="submit" className="btn primary" disabled={isCreating}>
                  {isCreating ? 'Creating...' : 'Create'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
};

export default DashboardPage;
