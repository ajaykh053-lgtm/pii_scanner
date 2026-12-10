import { useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../context/useAuth";

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [logoutError, setLogoutError] = useState("");

  async function handleLogout() {
    setLogoutError("");
    try {
      await logout();
    } catch {
      setLogoutError("Signed out on this device, but the server could not revoke the session.");
    } finally {
      navigate("/");
    }
  }

  return (
    <header className="sticky top-0 z-20 border-b border-line bg-white/95 backdrop-blur">
      <nav className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4">
        <Link to="/" className="flex shrink-0 items-center gap-2 font-display text-lg font-bold tracking-tight text-ink">
          <span className="grid size-9 place-items-center rounded-xl bg-teal text-sm text-white">E</span>
          Exposure Check
        </Link>
        <div className="flex items-center gap-2 text-sm sm:gap-5">
          {user ? (
            <>
              <NavLink to="/dashboard" className={({ isActive }) => `rounded-md px-2 py-2 hover:text-teal ${isActive ? "font-semibold text-teal" : "text-muted"}`}>Dashboard</NavLink>
              <NavLink to="/my-data" className={({ isActive }) => `hidden rounded-md px-2 py-2 hover:text-teal sm:inline-flex ${isActive ? "font-semibold text-teal" : "text-muted"}`}>My scans</NavLink>
              <Link to="/scan" className="rounded-md bg-teal px-3 py-2 font-medium text-white hover:bg-teal-dark">New scan</Link>
              <span className="hidden max-w-36 truncate text-muted md:inline">{user.displayName || user.email}</span>
              <button onClick={handleLogout} className="rounded-md px-2 py-2 text-muted hover:text-ink">
                Log out
              </button>
            </>
          ) : (
            <>
              <Link to="/login" className="rounded-md px-3 py-2 text-muted hover:text-teal">Log in</Link>
              <Link
                to="/register"
                className="rounded-md bg-teal px-4 py-2 font-medium text-white hover:bg-teal-dark"
              >
                Get started
              </Link>
            </>
          )}
        </div>
      </nav>
      {logoutError && <p role="alert" className="mx-auto max-w-6xl px-5 pb-3 text-xs text-risk-critical">{logoutError}</p>}
    </header>
  );
}
