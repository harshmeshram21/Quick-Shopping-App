import { useEffect, useState } from "react";
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
} from "firebase/auth";
import { useLocation, useNavigate } from "react-router-dom";
import {
  auth,
  hasFirebaseConfig,
  missingFirebaseEnvKeys,
} from "../services/firebase.js";

const AUTH_ERROR_MESSAGES = {
  "auth/invalid-credential": "Invalid email or password.",
  "auth/user-not-found": "No account found with this email.",
  "auth/wrong-password": "Incorrect password.",
  "auth/invalid-email": "Please enter a valid email address.",
  "auth/email-already-in-use":
    "An account with this email already exists. Try logging in.",
  "auth/weak-password": "Password must be at least 6 characters.",
  "auth/operation-not-allowed":
    "Email/Password sign-in is not enabled in Firebase Authentication.",
  "auth/invalid-api-key":
    "Firebase API key is invalid. Check your VITE_FIREBASE_* environment variables.",
  "auth/configuration-not-found":
    "Firebase Authentication is not configured for this project.",
  "auth/network-request-failed":
    "Network error while contacting Firebase. Check your connection and try again.",
  "auth/too-many-requests":
    "Too many failed attempts. Please wait a moment and try again.",
};

function getAuthErrorMessage(error) {
  if (error?.code && AUTH_ERROR_MESSAGES[error.code]) {
    return AUTH_ERROR_MESSAGES[error.code];
  }
  return error?.code
    ? `Authentication failed (${error.code}).`
    : "Something went wrong. Try again later.";
}

const Login = () => {
  const [mode, setMode] = useState("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const redirectPath = location.state?.from?.pathname || "/home";

  const isSignUp = mode === "signup";

  useEffect(() => {
    if (!hasFirebaseConfig || !auth) return undefined;
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      if (currentUser) {
        navigate(redirectPath, { replace: true });
      }
    });
    return unsubscribe;
  }, [navigate, redirectPath]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setErrorMsg("");

    if (!hasFirebaseConfig || !auth) {
      setErrorMsg(
        `Firebase is not configured. Missing: ${missingFirebaseEnvKeys.join(", ")}. Add them to .env (local) or Vercel project environment variables.`
      );
      return;
    }

    const trimmedEmail = email.trim();
    setLoading(true);

    try {
      if (isSignUp) {
        await createUserWithEmailAndPassword(auth, trimmedEmail, password);
      } else {
        await signInWithEmailAndPassword(auth, trimmedEmail, password);
      }
      navigate(redirectPath, { replace: true });
    } catch (error) {
      setErrorMsg(getAuthErrorMessage(error));
    } finally {
      setLoading(false);
    }
  };

  const handleReset = () => {
    setEmail("");
    setPassword("");
    setErrorMsg("");
  };

  const handleToggleMode = () => {
    setMode((prev) => (prev === "login" ? "signup" : "login"));
    setErrorMsg("");
  };

  return (
    <div className="flex items-center justify-center min-h-screen bg-gray-100">
      <div className="w-96 px-6 py-6 text-left bg-white shadow-md rounded-lg">
        <h3 className="text-xl font-semibold text-center">
          {isSignUp ? "Create Account" : "Login"}
        </h3>

        {!hasFirebaseConfig && (
          <p
            className="mt-3 rounded border border-amber-200 bg-amber-50 p-2 text-xs text-amber-800"
            role="alert"
          >
            Missing Firebase config: {missingFirebaseEnvKeys.join(", ")}
          </p>
        )}

        <form onSubmit={handleSubmit}>
          <div className="mt-4">
            <label className="block text-sm font-medium" htmlFor="email">
              Email
            </label>
            <input
              type="email"
              placeholder="Enter your email"
              id="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3 py-2 mt-1 border rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-blue-600"
              required
            />
          </div>
          <div className="mt-4">
            <label className="block text-sm font-medium" htmlFor="password">
              Password
            </label>
            <input
              type="password"
              placeholder="Enter your password"
              id="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3 py-2 mt-1 border rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-blue-600"
              required
            />
          </div>

          {errorMsg && (
            <p className="mt-3 text-sm text-red-600 text-center" role="alert">
              {errorMsg}
            </p>
          )}

          <div className="flex gap-3 mt-5">
            <button
              type="submit"
              disabled={loading}
              className={`flex-1 px-4 py-2 text-sm font-medium text-white rounded-md ${
                loading
                  ? "bg-blue-400 cursor-not-allowed"
                  : "bg-blue-600 hover:bg-blue-700"
              }`}
            >
              {loading
                ? isSignUp
                  ? "Creating..."
                  : "Logging in..."
                : isSignUp
                  ? "Sign Up"
                  : "Login"}
            </button>
            <button
              type="button"
              onClick={handleReset}
              disabled={loading}
              className="flex-1 px-4 py-2 text-sm font-medium text-gray-700 bg-gray-200 rounded-md hover:bg-gray-300 disabled:cursor-not-allowed disabled:opacity-60"
            >
              Reset
            </button>
          </div>
        </form>

        <div className="mt-4 text-center text-xs text-gray-600">
          <button
            type="button"
            onClick={handleToggleMode}
            className="text-blue-600 hover:underline"
          >
            {isSignUp
              ? "Already have an account? Login"
              : "Need an account? Create one"}
          </button>
        </div>

        <p className="text-xs text-gray-500 mt-3 text-center">
          Test credentials → Email:{" "}
          <span className="font-medium">demo@gmail.com</span>, Password:{" "}
          <span className="font-medium">Demo@1234</span>
        </p>
      </div>
    </div>
  );
};

export default Login;
