import { useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../context/useAuth";
import { useTheme } from "../context/useTheme";
import { LayoutDashboard, LogOut, Menu, Moon, Sun, Video, X } from "lucide-react";
import "./Header.css";

const Header = () => {
  const { isAuthenticated, user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

  const handleLogout = () => {
    logout();
    setMenuOpen(false);
    navigate("/login");
  };

  const closeMenu = () => setMenuOpen(false);

  return (
    <header className={`header ${theme === "dark" ? "dark" : "light"}`}>
      <div className="header-container">
        <Link to="/" className="logo" onClick={closeMenu}>
          <span className="logo-badge">
            <Video size={18} />
          </span>
          <span>VidSync</span>
        </Link>

        <nav className={`nav ${menuOpen ? "open" : ""}`}>
          {isAuthenticated && (
            <NavLink to="/dashboard" className="nav-link nav-dashboard" onClick={closeMenu}>
              <LayoutDashboard size={16} />
              <span>Dashboard</span>
            </NavLink>
          )}
          <NavLink to="/about" className="nav-link" onClick={closeMenu}>
            About
          </NavLink>
          <NavLink to="/pricing" className="nav-link" onClick={closeMenu}>
            Pricing
          </NavLink>
          <NavLink to="/faq" className="nav-link" onClick={closeMenu}>
            FAQ
          </NavLink>
          <NavLink to="/contact" className="nav-link" onClick={closeMenu}>
            Contact
          </NavLink>

          <div className="nav-actions">
            {isAuthenticated ? (
              <>
                <span className="user-pill">
                  <span className="user-avatar">
                    {(user?.firstName?.[0] ?? "U").toUpperCase()}
                  </span>
                  <span>{user ? [user.firstName, user.middleName].filter(Boolean).join(" ") : "User"}</span>
                </span>
                <button className="btn-ghost" onClick={handleLogout} title="Logout">
                  <LogOut size={16} />
                  <span>Logout</span>
                </button>
              </>
            ) : (
              <>
                <Link to="/login" className="nav-link" onClick={closeMenu}>
                  Login
                </Link>
                <Link to="/register" className="btn-primary-nav" onClick={closeMenu}>
                  Get Started
                </Link>
              </>
            )}

            <button
              className="btn-icon-toggle"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              title={theme === "light" ? "Switch to Dark Mode" : "Switch to Light Mode"}
            >
              {theme === "light" ? <Moon size={17} /> : <Sun size={17} />}
            </button>
          </div>
        </nav>

        <button
          className="menu-toggle"
          onClick={() => setMenuOpen(!menuOpen)}
          aria-label="Toggle Menu"
        >
          {menuOpen ? <X size={22} /> : <Menu size={22} />}
        </button>
      </div>
    </header>
  );
};

export default Header;
