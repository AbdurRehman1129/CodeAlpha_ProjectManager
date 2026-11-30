import { Link, NavLink } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import Avatar from './Avatar.jsx';
import NotificationBell from './NotificationBell.jsx';

export function Logo() {
  return (
    <span className="logo">
      <svg viewBox="0 0 32 32" width="28" height="28" aria-hidden="true">
        <rect width="32" height="32" rx="8" fill="currentColor" />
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
        </nav>
        <div className="nav-right">
          <NotificationBell />
          <span className="nav-user" title={user.email}>
            <Avatar name={user.name} size="sm" title="" />
            <span className="nav-name">{user.name}</span>
          </span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={logout}>Log out</button>
        </div>
      </div>
    </header>
  );
}
