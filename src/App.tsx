import React from "react";
import { Route, Routes, Navigate } from "react-router-dom";
import { useJsApiLoader } from "@react-google-maps/api";
import AdminDashboard from "./components/admin/AdminDashboard";
import OfficerView from "./components/officer/OfficerView";
import AdminLogin from "./components/auth/AdminLogin";
import OfficerLogin from "./components/auth/OfficerLogin";
import PrivateRoute from "./components/auth/PrivateRoute";
import { useAuthState } from "react-firebase-hooks/auth";
import { auth } from "./firebaseConfig";
import "./App.css";

// Keep libraries array as constant outside component to prevent reloading
const GOOGLE_MAPS_LIBRARIES: ["geometry", "marker", "places"] = [
  "geometry",
  "marker",
  "places",
];

const App: React.FC = () => {
  const { isLoaded } = useJsApiLoader({
    id: "google-map-script",
    googleMapsApiKey: import.meta.env.VITE_GOOGLE_MAPS_API_KEY || "",
    libraries: GOOGLE_MAPS_LIBRARIES,
  });

  const [user, loading] = useAuthState(auth);

  if (loading || !isLoaded) {
    return (
      <div
        style={{
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          minHeight: "100vh",
          backgroundColor: "#f7fafc",
        }}
      >
        <div
          style={{
            backgroundColor: "white",
            padding: "40px",
            borderRadius: "12px",
            boxShadow: "0 4px 12px rgba(0,0,0,0.1)",
            textAlign: "center",
          }}
        >
          <div
            style={{
              display: "inline-block",
              width: "40px",
              height: "40px",
              border: "4px solid #f3f3f3",
              borderTop: "4px solid #3498db",
              borderRadius: "50%",
              animation: "spin 2s linear infinite",
              marginBottom: "20px",
            }}
          ></div>
          <h2 style={{ color: "#1a365d", margin: 0 }}>
            {loading ? "Authenticating..." : "Loading Google Maps..."}
          </h2>
        </div>
        <style>{`
          @keyframes spin {
            0% { transform: rotate(0deg); }
            100% { transform: rotate(360deg); }
          }
        `}</style>
      </div>
    );
  }

  return (
    <div>
      {/* Removed all navigation - clean interface */}

      <Routes>
        <Route path="/admin-login" element={<AdminLogin />} />
        <Route path="/ol" element={<OfficerLogin />} />
        <Route path="/officer-login" element={<OfficerLogin />} />
        <Route path="/officer" element={<OfficerView />} />
        <Route path="/officer-dashboard" element={<OfficerView />} />
        <Route
          path="/admin"
          element={
            <PrivateRoute>
              <AdminDashboard />
            </PrivateRoute>
          }
        />
        <Route
          path="/"
          element={<Navigate to={user ? "/admin" : "/admin-login"} />}
        />
        {/* Catch all other routes and redirect to admin login */}
        <Route path="*" element={<Navigate to="/admin-login" />} />
      </Routes>
    </div>
  );
};

export default App;
