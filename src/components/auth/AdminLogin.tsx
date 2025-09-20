import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { signInWithEmailAndPassword } from "firebase/auth";
import { auth } from "../../firebaseConfig";
import policeLogo from "../../Emblem_of_Goa_Police.png";

const AdminLogin: React.FC = () => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const navigate = useNavigate();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      // Use Firebase Auth for secure authentication
      const userCredential = await signInWithEmailAndPassword(auth, email, password);
      
      // Verify admin role (you can add custom claims or check against a whitelist)
      const user = userCredential.user;
      
      // For now, check if email contains admin - in production, use Firebase custom claims
      if (!email.includes('admin') && !email.includes('goapolice')) {
        throw new Error('Unauthorized: Admin access required');
      }

      // Store admin session
      sessionStorage.setItem(
        "adminSession",
        JSON.stringify({
          email: user.email,
          role: "admin",
          loginTime: new Date().toISOString(),
          uid: user.uid,
        })
      );

      navigate("/admin");
    } catch (err: any) {
      if (err.code === 'auth/user-not-found' || err.code === 'auth/wrong-password') {
        setError("Invalid credentials. Please check your email and password.");
      } else if (err.code === 'auth/invalid-email') {
        setError("Invalid email format.");
      } else if (err.message.includes('Unauthorized')) {
        setError("Access denied. Admin privileges required.");
      } else {
        setError("Authentication failed. Please try again.");
      }
      console.error('Login error:', err);
    }
    setLoading(false);
  };

  return (
    <div
      style={{
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
        minHeight: "100vh",
        backgroundColor: "#1a202c",
        backgroundImage: "linear-gradient(135deg, #1a202c 0%, #2d3748 100%)",
      }}
    >
      <div
        style={{
          backgroundColor: "white",
          padding: "50px",
          borderRadius: "15px",
          boxShadow: "0 10px 25px rgba(0, 0, 0, 0.2)",
          width: "100%",
          maxWidth: "450px",
          border: "3px solid #3182ce",
        }}
      >
        <div style={{ textAlign: "center", marginBottom: "40px" }}>
          <img
            src={policeLogo}
            alt="Goa Police Logo"
            style={{
              width: "100px",
              height: "auto",
              margin: "0 auto 20px",
            }}
          />
          <h1
            style={{ color: "#1a365d", marginBottom: "10px", fontSize: "28px" }}
          >
            Goa Police
          </h1>
          <h2
            style={{ color: "#3182ce", marginBottom: "10px", fontSize: "20px" }}
          >
            Admin Portal
          </h2>
          <p style={{ color: "#666", fontSize: "14px" }}>
            Secure Administrative Access
          </p>
        </div>

        {error && (
          <div
            style={{
              backgroundColor: "#fed7d7",
              border: "2px solid #feb2b2",
              color: "#c53030",
              padding: "15px",
              borderRadius: "8px",
              marginBottom: "25px",
              fontSize: "14px",
              fontWeight: "bold",
              textAlign: "center",
            }}
          >
            🚨 {error}
          </div>
        )}

        <form onSubmit={handleLogin}>
          <div style={{ marginBottom: "25px" }}>
            <label
              style={{
                display: "block",
                marginBottom: "8px",
                fontWeight: "bold",
                color: "#2d3748",
              }}
            >
              Admin Email:
            </label>
            <input
              type="email"
              id="email"
              name="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Enter admin email"
              required
              style={{
                width: "100%",
                padding: "15px",
                border: "2px solid #e2e8f0",
                borderRadius: "8px",
                fontSize: "16px",
                transition: "border-color 0.3s",
                outline: "none",
              }}
              onFocus={(e) => (e.target.style.borderColor = "#3182ce")}
              onBlur={(e) => (e.target.style.borderColor = "#e2e8f0")}
            />
          </div>

          <div style={{ marginBottom: "30px" }}>
            <label
              style={{
                display: "block",
                marginBottom: "8px",
                fontWeight: "bold",
                color: "#2d3748",
              }}
            >
              Admin Password:
            </label>
            <input
              type="password"
              id="password"
              name="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter admin password"
              required
              style={{
                width: "100%",
                padding: "15px",
                border: "2px solid #e2e8f0",
                borderRadius: "8px",
                fontSize: "16px",
                transition: "border-color 0.3s",
                outline: "none",
              }}
              onFocus={(e) => (e.target.style.borderColor = "#3182ce")}
              onBlur={(e) => (e.target.style.borderColor = "#e2e8f0")}
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            style={{
              width: "100%",
              padding: "15px",
              backgroundColor: loading ? "#a0aec0" : "#3182ce",
              color: "white",
              border: "none",
              borderRadius: "8px",
              fontSize: "18px",
              fontWeight: "bold",
              cursor: loading ? "not-allowed" : "pointer",
              transition: "background-color 0.3s",
              boxShadow: "0 4px 12px rgba(49, 130, 206, 0.3)",
            }}
            onMouseOver={(e) => {
              if (!loading) {
                e.currentTarget.style.backgroundColor = "#2c5aa0";
              }
            }}
            onMouseOut={(e) => {
              if (!loading) {
                e.currentTarget.style.backgroundColor = "#3182ce";
              }
            }}
          >
            {loading ? "Authenticating..." : "Secure Login"}
          </button>
        </form>

        <div
          style={{
            marginTop: "30px",
            padding: "15px",
            backgroundColor: "#edf2f7",
            borderRadius: "8px",
            fontSize: "12px",
            color: "#4a5568",
            textAlign: "center",
          }}
        >
          🔒 This portal is secured and monitored. Unauthorized access is
          prohibited.
        </div>
      </div>
    </div>
  );
};

export default AdminLogin;
