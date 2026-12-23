import React from "react";
import { Link } from "react-router-dom";
import {
  Video,
  Shield,
  MessageCircle,
  UserPlus,
  Settings,
  Send,
  Star,
  LayoutDashboard,
  Sparkles,
  ArrowRight,
} from "lucide-react";
import { useAuth } from "../../context/useAuth";

const HomePage = () => {
  const { isAuthenticated } = useAuth();

  return (
    <div className="homepage">
      <section
        className="hero-section"
        style={{
          textAlign: "center",
          padding: "5rem 1.5rem 4rem",
          maxWidth: "900px",
          margin: "0 auto",
        }}
      >
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "0.4rem",
            padding: "0.35rem 0.9rem",
            borderRadius: "999px",
            background: "var(--primary-light)",
            color: "var(--primary-color)",
            fontSize: "0.82rem",
            fontWeight: 700,
            marginBottom: "1.25rem",
          }}
        >
          <Sparkles size={14} /> Real-Time Video + AI Captions &amp; Summaries
        </span>

        <h1
          style={{
            fontSize: "clamp(2.2rem, 5vw, 3.3rem)",
            fontWeight: 800,
            letterSpacing: "-0.03em",
            lineHeight: 1.15,
            marginBottom: "1rem",
          }}
        >
          Meet, collaborate, and capture every insight with VidSync
        </h1>

        <p
          style={{
            fontSize: "1.12rem",
            color: "var(--text-secondary)",
            maxWidth: "640px",
            margin: "0 auto 2rem",
          }}
        >
          Crystal-clear WebRTC video calls, instant room chat, live AI transcription, and automated meeting summaries in one modern workspace.
        </p>

        <div style={{ display: "flex", justifyContent: "center", gap: "1rem", flexWrap: "wrap" }}>
          {isAuthenticated ? (
            <Link
              to="/dashboard"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "0.55rem",
                background: "linear-gradient(135deg, #5865F2, #00aff0)",
                color: "#fff",
                padding: "0.85rem 1.75rem",
                borderRadius: "12px",
                textDecoration: "none",
                fontWeight: 700,
                boxShadow: "0 8px 22px rgba(88, 101, 242, 0.35)",
              }}
            >
              <LayoutDashboard size={18} />
              <span>Open Dashboard</span>
              <ArrowRight size={17} />
            </Link>
          ) : (
            <>
              <Link
                to="/register"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "0.55rem",
                  background: "linear-gradient(135deg, #5865F2, #00aff0)",
                  color: "#fff",
                  padding: "0.85rem 1.75rem",
                  borderRadius: "12px",
                  textDecoration: "none",
                  fontWeight: 700,
                  boxShadow: "0 8px 22px rgba(88, 101, 242, 0.35)",
                }}
              >
                <span>Get Started Free</span>
                <ArrowRight size={17} />
              </Link>
              <Link
                to="/login"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "0.5rem",
                  background: "var(--bg-secondary)",
                  color: "var(--text-primary)",
                  border: "1px solid var(--border-color)",
                  padding: "0.85rem 1.6rem",
                  borderRadius: "12px",
                  textDecoration: "none",
                  fontWeight: 600,
                }}
              >
                Sign In
              </Link>
            </>
          )}
        </div>
      </section>

      <section className="features-section" style={{ padding: "3.5rem 2rem", textAlign: "center" }}>
        <h2 style={{ marginBottom: "2rem", fontSize: "1.85rem", fontWeight: 700 }}>Core Features</h2>
        <div
          className="features-grid"
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))",
            gap: "1.5rem",
            maxWidth: "1100px",
            margin: "0 auto",
          }}
        >
          <FeatureCard icon={<Video size={32} />} title="HD Video" desc="Low-latency WebRTC video and audio rooms." />
          <FeatureCard icon={<Shield size={32} />} title="Secure Rooms" desc="Token-authenticated sessions and private room links." />
          <FeatureCard icon={<MessageCircle size={32} />} title="Live Chat & AI" desc="Real-time messaging, live captions, and AI summaries." />
          <FeatureCard icon={<UserPlus size={32} />} title="Instant Join" desc="Create a room or join in one click with a room code." />
        </div>
      </section>

      <section
        className="how-it-works"
        style={{
          padding: "4rem 2rem",
          backgroundColor: "var(--bg-secondary)",
          borderTop: "1px solid var(--border-color)",
          borderBottom: "1px solid var(--border-color)",
        }}
      >
        <h2 style={{ textAlign: "center", marginBottom: "2.25rem", fontSize: "1.85rem", fontWeight: 700 }}>
          How It Works
        </h2>
        <div
          className="steps"
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
            gap: "2rem",
            maxWidth: "960px",
            margin: "0 auto",
            textAlign: "center",
          }}
        >
          <StepCard icon={<UserPlus size={32} />} title="1. Sign In" desc="Create or access your VidSync workspace in seconds." />
          <StepCard icon={<Settings size={32} />} title="2. Create or Join" desc="Open a room from your Dashboard or paste an invite code." />
          <StepCard icon={<Send size={32} />} title="3. Collaborate" desc="Video call, chat, and generate AI meeting summaries." />
        </div>
      </section>

      <section className="reviews-section" style={{ padding: "4rem 2rem", textAlign: "center" }}>
        <h2 style={{ marginBottom: "2rem", fontSize: "1.85rem", fontWeight: 700 }}>User Reviews</h2>
        <div
          className="reviews-grid"
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
            gap: "1.5rem",
            maxWidth: "1050px",
            margin: "0 auto",
          }}
        >
          <ReviewCard name="Alex Y." text="Really clean meeting experience! Live captions and summaries save so much time." />
          <ReviewCard name="Emma K." text="Creating a room and sharing the invite link takes literally two seconds." />
          <ReviewCard name="Mark A." text="Fast, intuitive, and the dark mode studio feels super comfortable." />
        </div>
      </section>
    </div>
  );
};

interface CardWithIconProps {
  icon: React.ReactNode;
  title: string;
  desc: string;
}

const FeatureCard = ({ icon, title, desc }: CardWithIconProps) => (
  <div
    className="feature-card"
    style={{
      backgroundColor: "var(--bg-secondary)",
      border: "1px solid var(--border-color)",
      padding: "1.75rem",
      borderRadius: "16px",
      boxShadow: "var(--card-shadow)",
      textAlign: "left",
    }}
  >
    <div style={{ color: "var(--primary-color)", marginBottom: "0.75rem" }}>{icon}</div>
    <h3 style={{ marginBottom: "0.4rem", fontSize: "1.1rem" }}>{title}</h3>
    <p style={{ fontSize: "0.92rem", color: "var(--text-secondary)" }}>{desc}</p>
  </div>
);

const StepCard = ({ icon, title, desc }: CardWithIconProps) => (
  <div style={{ padding: "1rem" }}>
    <div style={{ color: "var(--primary-color)", marginBottom: "0.75rem" }}>{icon}</div>
    <h3 style={{ marginBottom: "0.4rem" }}>{title}</h3>
    <p style={{ fontSize: "0.92rem", color: "var(--text-secondary)" }}>{desc}</p>
  </div>
);

interface ReviewCardProps {
  name: string;
  text: string;
}

const ReviewCard = ({ name, text }: ReviewCardProps) => (
  <div
    style={{
      backgroundColor: "var(--bg-secondary)",
      border: "1px solid var(--border-color)",
      padding: "1.5rem",
      borderRadius: "16px",
      textAlign: "left",
      boxShadow: "var(--card-shadow)",
    }}
  >
    <p style={{ fontStyle: "italic", marginBottom: "0.85rem", color: "var(--text-secondary)" }}>
      "{text}"
    </p>
    <p style={{ fontWeight: 700, display: "flex", alignItems: "center", gap: "0.4rem" }}>
      <Star size={16} color="#f59e0b" fill="#f59e0b" /> {name}
    </p>
  </div>
);

export default HomePage;
