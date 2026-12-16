import { Link, NavLink } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import Avatar from './Avatar.jsx';
import NotificationBell from './NotificationBell.jsx';
import ThemeToggle from './ThemeToggle.jsx';

export function Logo() {
  return (
    <span className="logo">
      <svg viewBox="0 0 32 32" width="28" height="28" aria-hidden="true">
        <defs><linearGradient id="tf-logo" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#8b5cf6" /><stop offset="1" stopColor="#ec4899" /></linearGradient></defs>
        <rect width="32" height="32" rx="9" fill="url(#tf-logo)" />
        <path d="M9 16.5l4.5 4.5L23 11.5" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      TaskFlow
    </span>
  );
}

export default function Navbar() {
  const { user, logout } = useAuth();
  return (
    <header className="navbar">
      <div className="nav-inner">
        <Link to="/" className="brand" aria-label="TaskFlow home"><Logo /></Link>
        <nav className="nav-links" aria-label="Main">
          <NavLink to="/" end>Projects</NavLink>
          <NavLink to="/profile">Profile</NavLink>
        </nav>
        <div className="nav-right">
          <ThemeToggle />
          <NotificationBell />
          <Link to="/profile" className="nav-user" title={`${user.email} · Edit profile`}>
            <Avatar name={user.name} size="sm" title="" />
            <span className="nav-name">{user.name}</span>
          </Link>
          <button type="button" className="btn btn-ghost btn-sm" onClick={logout}>Log out</button>
        </div>
      </div>
    </header>
  );
}
