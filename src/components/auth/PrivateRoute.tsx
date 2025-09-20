import React from "react";
import { auth } from "../../firebaseConfig";
import { Navigate } from "react-router-dom";
import { useAuthState } from "react-firebase-hooks/auth";

interface PrivateRouteProps {
  children: React.ReactElement;
}

const PrivateRoute: React.FC<PrivateRouteProps> = ({ children }) => {
  const [user, loading] = useAuthState(auth);

  if (loading) {
    return <div>Loading...</div>;
  }

  return user ? children : <Navigate to="/login" />;
};

export default PrivateRoute;
