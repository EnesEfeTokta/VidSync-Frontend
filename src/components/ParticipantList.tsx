import { Phone } from 'lucide-react';
import type { Participant } from '../types';

interface ParticipantListProps {
  participants: Participant[];
  currentUserId: string | undefined;
  isCallActive: boolean;
  onCallUser: (targetUserId: string) => void;
}

const ParticipantList = ({
  participants,
  currentUserId,
  isCallActive,
  onCallUser,
}: ParticipantListProps) => {
  return (
    <div className="participant-list">
      {participants.map((p) => (
        <div className="participant-item" key={p.id}>
          <div className="participant-avatar-wrap">
            <div className="participant-avatar">
              {p.firstName.charAt(0).toUpperCase()}
            </div>
            <span className="online-indicator" />
          </div>
          <div className="participant-info">
            <span className="participant-name">{p.firstName}</span>
            {p.id === currentUserId && <span className="participant-tag">You</span>}
          </div>
          {p.id !== currentUserId && (
            <button
              className="call-button"
              onClick={() => onCallUser(p.id)}
              disabled={isCallActive}
              title={isCallActive ? 'Already in a call' : `Call ${p.firstName}`}
            >
              <Phone size={15} />
            </button>
          )}
        </div>
      ))}
    </div>
  );
};

export default ParticipantList;
