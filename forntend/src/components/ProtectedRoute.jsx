import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/useAuth";

export default function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) {
    return (
      <main className="grid min-h-[50vh] place-items-center px-5">
        <p className="text-sm text-muted" role="status">Loading your account…</p>
      </main>
    );
  }
  return user ? children : <Navigate to="/login" replace state={{ from: location }} />;
}
