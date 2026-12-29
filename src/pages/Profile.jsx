import { useEffect, useState } from "react";
import { onAuthStateChanged, signOut } from "firebase/auth";
import { FaUserCircle } from "react-icons/fa";
import { Link, useNavigate } from "react-router-dom";
import Loading from "../components/Loading";
import { auth, hasFirebaseConfig } from "../services/firebase";

function Profile() {
  const navigate = useNavigate();
  const [user, setUser] = useState(() => auth?.currentUser ?? null);
  const [checkingAuth, setCheckingAuth] = useState(() =>
    Boolean(hasFirebaseConfig && auth && !auth.currentUser)
  );
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!hasFirebaseConfig || !auth) return undefined;

    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setCheckingAuth(false);
    });
    return unsubscribe;
  }, []);

  const handleSignOut = async () => {
    if (!auth || signingOut) return;
    setSigningOut(true);
    setError("");
    try {
      await signOut(auth);
      navigate("/");
    } catch (err) {
      setError(err?.message || "Could not sign out. Please try again.");
      setSigningOut(false);
    }
  };

  if (checkingAuth) return <Loading />;

  return (
    <div className="container mx-auto max-w-2xl p-4 md:p-6">
      <h2 className="text-xl md:text-2xl font-bold text-gray-800 mb-6">
        Profile
      </h2>

      {!user ? (
        <div className="rounded-lg border border-gray-200 bg-white p-6 text-center shadow-sm">
          <FaUserCircle className="mx-auto mb-3 text-5xl text-gray-400" />
          <p className="text-gray-700 font-medium mb-2">
            {hasFirebaseConfig
              ? "You are not signed in."
              : "Firebase authentication is not configured."}
          </p>
          <p className="text-sm text-gray-500 mb-5">
            Sign in to view your account details.
          </p>
          <Link
            to="/"
            className="inline-block px-4 py-2 bg-blue-600 text-white rounded-md text-sm hover:bg-blue-700 transition"
          >
            Go to Login
          </Link>
        </div>
      ) : (
        <div className="rounded-lg border border-gray-200 bg-white p-6 shadow-sm space-y-5">
          <div className="flex items-center gap-4 border-b border-gray-100 pb-4">
            <FaUserCircle className="text-5xl text-blue-500 shrink-0" />
            <div className="min-w-0">
              <h3 className="text-lg font-semibold text-gray-900 truncate">
                {user.displayName || user.email || "Signed-in User"}
              </h3>
              <p className="text-sm text-gray-600 truncate">{user.email}</p>
            </div>
          </div>

          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div>
              <dt className="text-gray-500">User ID</dt>
              <dd className="font-mono text-xs text-gray-800 break-all mt-0.5">
                {user.uid}
              </dd>
            </div>
            <div>
              <dt className="text-gray-500">Email Verified</dt>
              <dd className="font-medium text-gray-800 mt-0.5">
                {user.emailVerified ? "Verified" : "Not verified"}
              </dd>
            </div>
            {user.metadata?.creationTime && (
              <div>
                <dt className="text-gray-500">Account Created</dt>
                <dd className="text-gray-800 mt-0.5">
                  {new Date(user.metadata.creationTime).toLocaleString()}
                </dd>
              </div>
            )}
            {user.metadata?.lastSignInTime && (
              <div>
                <dt className="text-gray-500">Last Sign-In</dt>
                <dd className="text-gray-800 mt-0.5">
                  {new Date(user.metadata.lastSignInTime).toLocaleString()}
                </dd>
              </div>
            )}
          </dl>

          {error && (
            <p className="text-sm text-red-600" role="alert">
              {error}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 pt-4">
            <div className="flex flex-wrap gap-2">
              <Link
                to="/orders"
                className="px-4 py-2 bg-blue-600 text-white rounded-md text-sm hover:bg-blue-700 transition"
              >
                View Orders
              </Link>
              <Link
                to="/cart"
                className="px-4 py-2 bg-gray-100 text-gray-700 border border-gray-300 rounded-md text-sm hover:bg-gray-200 transition"
              >
                View Cart
              </Link>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              disabled={signingOut}
              className="px-4 py-2 bg-red-500 text-white rounded-md text-sm hover:bg-red-600 transition disabled:cursor-not-allowed disabled:opacity-60"
            >
              {signingOut ? "Signing out..." : "Sign Out"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default Profile;
