import { useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import Loading from "./Loading";
import { auth, hasFirebaseConfig } from "../services/firebase";

function ProtectedRoute() {
  const location = useLocation();
  const [user, setUser] = useState(() => auth?.currentUser ?? null);
  const [checkingAuth, setCheckingAuth] = useState(() =>
    Boolean(hasFirebaseConfig && auth && !auth.currentUser)
  );

  useEffect(() => {
    if (!hasFirebaseConfig || !auth) return undefined;

    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setCheckingAuth(false);
    });
    return unsubscribe;
  }, []);

  if (checkingAuth) {
    return <Loading />;
  }

  if (!hasFirebaseConfig || !auth || !user) {
    return <Navigate to="/" replace state={{ from: location }} />;
  }

  return <Outlet />;
}

export default ProtectedRoute;
