import React, { useState, useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { db } from "../../firebaseConfig";
import {
  collection,
  query,
  where,
  getDocs,
  updateDoc,
  doc,
} from "firebase/firestore";
import policeLogo from "../../Emblem_of_Goa_Police.png";

const OfficerLogin: React.FC = () => {
  const [officerId, setOfficerId] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [verificationCode, setVerificationCode] = useState("");
  const [step, setStep] = useState<"id" | "phone" | "verification">("id");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [officerData, setOfficerData] = useState<any>(null);
  const [deploymentData, setDeploymentData] = useState<any>(null);
  const [isDeploymentLogin, setIsDeploymentLogin] = useState(false);

  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    // Check if officer ID and deployment token are provided in URL
    const params = new URLSearchParams(location.search);
    const idFromUrl = params.get("id");
    const tokenFromUrl = params.get("token");

    if (idFromUrl && tokenFromUrl) {
      setOfficerId(idFromUrl);
      setIsDeploymentLogin(true);
      verifyDeploymentToken(idFromUrl, tokenFromUrl);
    } else if (idFromUrl) {
      setOfficerId(idFromUrl);
      setStep("phone");
    }
  }, [location]);

  const verifyDeploymentToken = async (officerId: string, token: string) => {
    setLoading(true);
    setError("");

    try {
      // Check if deployment token is valid and not expired
      const deploymentQuery = query(
        collection(db, "officer_deployments"),
        where("officerId", "==", officerId),
        where("deploymentToken", "==", token),
        where("isActive", "==", true)
      );

      const deploymentSnapshot = await getDocs(deploymentQuery);

      if (deploymentSnapshot.empty) {
        setError(
          "Invalid or expired deployment link. Please contact your supervisor."
        );
        setLoading(false);
        return;
      }

      const deploymentDoc = deploymentSnapshot.docs[0];
      const deployment = deploymentDoc.data();

      // Check if token is still valid (not expired)
      const now = new Date();
      const validUntil = deployment.validUntil.toDate();

      if (now > validUntil) {
        setError(
          "Deployment access has expired. You now have basic dashboard access only."
        );
        // Update deployment status to expired
        await updateDoc(doc(db, "officer_deployments", deploymentDoc.id), {
          status: "expired",
          isActive: false,
        });
        setLoading(false);
        return;
      }

      // Get officer data
      const officerQuery = query(
        collection(db, "officers"),
        where("id", "==", officerId)
      );
      const officerSnapshot = await getDocs(officerQuery);

      if (officerSnapshot.empty) {
        setError("Officer not found. Please contact your administrator.");
        setLoading(false);
        return;
      }

      const officerDoc = officerSnapshot.docs[0];
      const officer = { ...officerDoc.data(), docId: officerDoc.id };

      setOfficerData(officer);
      setDeploymentData({
        ...deployment,
        docId: deploymentDoc.id,
        validUntil: validUntil,
      });

      // Auto-login for deployment access
      await loginWithDeploymentToken(officer, deployment);
    } catch (error) {
      console.error("Error verifying deployment token:", error);
      setError("Error verifying deployment access. Please try again.");
    }
    setLoading(false);
  };

  const loginWithDeploymentToken = async (officer: any, deployment: any) => {
    try {
      // Update officer login time
      await updateDoc(doc(db, "officers", officer.docId), {
        lastLoginAt: new Date().toISOString(),
        currentLoginType: "deployment",
      });

      // Store officer session with deployment info
      sessionStorage.setItem(
        "officerSession",
        JSON.stringify({
          docId: officer.docId, // Add this
          id: officer.id,
          name: officer.name,
          rank: officer.rank,
          department: officer.department,
          hierarchyLevel: officer.hierarchyLevel,
          supervisorId: officer.supervisorId,
          deploymentId: deployment.deploymentId,
          deploymentName: deployment.deploymentName,
          deploymentArea: deployment.area,
          validUntil: deployment.validUntil.toISOString(),
          loginType: "deployment",
          hasDeploymentAccess: true,
        })
      );

      // Show success message with deployment info
      const validUntilFormatted = deployment.validUntil.toLocaleDateString(
        "en-IN",
        {
          year: "numeric",
          month: "short",
          day: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        }
      );

      alert(
        `✅ Deployment Login Successful!\n\nDeployment: ${deployment.deploymentName}\nValid until: ${validUntilFormatted}\n\nProceeding to officer dashboard...`
      );

      // Redirect to officer dashboard
      navigate("/officer-dashboard");
    } catch (error) {
      console.error("Error during deployment login:", error);
      setError("Login failed. Please try again.");
    }
  };

  const verifyOfficerId = async () => {
    if (!officerId.trim()) {
      setError("Please enter your Officer ID");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const q = query(
        collection(db, "officers"),
        where("id", "==", officerId.trim())
      );
      const querySnapshot = await getDocs(q);

      if (querySnapshot.empty) {
        setError("Officer ID not found. Please contact your administrator.");
        setLoading(false);
        return;
      }

      const officerDoc = querySnapshot.docs[0];
      setOfficerData({ ...officerDoc.data(), docId: officerDoc.id });
      setStep("phone");
    } catch (err) {
      setError("Error verifying Officer ID. Please try again.");
      console.error(err);
    }
    setLoading(false);
  };

  const sendVerificationSMS = async () => {
    if (!phoneNumber.trim()) {
      setError("Please enter your registered phone number");
      return;
    }

    // Clean phone number
    const cleanPhone = phoneNumber.replace(/\D/g, "");
    if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
      setError("Please enter a valid 10-digit phone number");
      return;
    }

    if (officerData.phoneNumber !== cleanPhone) {
      setError("Phone number doesn't match our records");
      return;
    }

    setLoading(true);
    setError("");

    try {
      // Generate 6-digit verification code
      const code = Math.floor(100000 + Math.random() * 900000).toString();

      // Send SMS with verification code
      const response = await fetch("/api/send-sms", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          to: cleanPhone,
          message: `Goa Police Portal: Your verification code is ${code}. Valid for 5 minutes. Do not share this code.`,
        }),
      });

      if (!response.ok) {
        // If SMS fails, show code on screen as a fallback for development
        alert(`SMS failed. For dev login, use code: ${code}`);
        console.warn("SMS sending failed. Displaying code for development.");
      }

      // Store verification code temporarily (in production, use secure storage)
      sessionStorage.setItem("verificationCode", code);
      sessionStorage.setItem(
        "codeExpiry",
        (Date.now() + 5 * 60 * 1000).toString()
      );

      setStep("verification");
    } catch (err) {
      // Also display code on screen if there's a network error etc.
      const code = sessionStorage.getItem("verificationCode"); // Check if code was generated before error
      if (code) {
        alert(`SMS failed. For dev login, use code: ${code}`);
      }
      setError("Failed to send verification code. Please try again.");
      console.error(err);
    }
    setLoading(false);
  };

  const verifyCodeAndLogin = async () => {
    if (!verificationCode.trim()) {
      setError("Please enter the verification code");
      return;
    }

    const storedCode = sessionStorage.getItem("verificationCode");
    const codeExpiry = sessionStorage.getItem("codeExpiry");

    if (!storedCode || !codeExpiry || Date.now() > parseInt(codeExpiry)) {
      setError("Verification code expired. Please request a new one.");
      return;
    }

    if (verificationCode !== storedCode) {
      setError("Invalid verification code");
      return;
    }

    setLoading(true);
    setError("");

    try {
      // Update officer as active
      await updateDoc(doc(db, "officers", officerData.docId), {
        isActive: true,
        lastLoginAt: new Date().toISOString(),
        currentLoginType: "manual",
      });

      // Clear verification data
      sessionStorage.removeItem("verificationCode");
      sessionStorage.removeItem("codeExpiry");

      // Check for active deployments for this officer
      const activeDeploymentQuery = query(
        collection(db, "officer_deployments"),
        where("officerId", "==", officerData.id),
        where("isActive", "==", true)
      );

      const activeDeploymentSnapshot = await getDocs(activeDeploymentQuery);
      let activeDeployment = null;
      let hasActiveDeployment = false;

      if (!activeDeploymentSnapshot.empty) {
        const deploymentDoc = activeDeploymentSnapshot.docs[0];
        const deployment = deploymentDoc.data();

        // Check if deployment is still valid (not expired)
        const now = new Date();
        const validUntil = deployment.validUntil.toDate();

        if (now <= validUntil) {
          activeDeployment = deployment;
          hasActiveDeployment = true;
          console.log("Found active deployment for officer:", deployment);
        }
      }

      // Store officer session with deployment data if available
      sessionStorage.setItem(
        "officerSession",
        JSON.stringify({
          docId: officerData.docId,
          id: officerData.id,
          name: officerData.name,
          rank: officerData.rank,
          department: officerData.department,
          hierarchyLevel: officerData.hierarchyLevel,
          supervisorId: officerData.supervisorId,
          loginType: "manual",
          hasDeploymentAccess: hasActiveDeployment,
          deploymentArea: activeDeployment?.area || [],
          deploymentId: activeDeployment?.deploymentId || null,
          deploymentName: activeDeployment?.deploymentName || null,
          validUntil:
            activeDeployment?.validUntil?.toDate()?.toISOString() || null,
        })
      );

      // Redirect to officer dashboard
      navigate("/officer-dashboard");
    } catch (err) {
      setError("Login failed. Please try again.");
      console.error(err);
    }
    setLoading(false);
  };

  // Show loading screen during deployment token verification
  if (isDeploymentLogin && loading) {
    return (
      <div
        style={{
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          minHeight: "100vh",
          backgroundColor: "#f5f5f5",
        }}
      >
        <div
          style={{
            backgroundColor: "white",
            padding: "40px",
            borderRadius: "10px",
            boxShadow: "0 4px 6px rgba(0, 0, 0, 0.1)",
            textAlign: "center",
          }}
        >
          <h3 style={{ color: "#1a365d", marginBottom: "20px" }}>
            🔍 Verifying Deployment Access...
          </h3>
          <p style={{ color: "#666" }}>
            Please wait while we verify your deployment credentials.
          </p>
        </div>
      </div>
    );
  }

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
        <div style={{ textAlign: "center", marginBottom: "30px" }}>
          <img
            src={policeLogo}
            alt="Goa Police Logo"
            style={{
              width: "100px",
              height: "auto",
              margin: "0 auto 20px",
            }}
          />
          <h2 style={{ color: "#1a365d", marginBottom: "10px" }}>
            {isDeploymentLogin ? "🚨 Deployment Access" : "Goa Police Portal"}
          </h2>
          <p style={{ color: "#666", fontSize: "14px" }}>
            {isDeploymentLogin
              ? "Deployment Authentication"
              : "Officer Authentication"}
          </p>
        </div>

        {error && (
          <div
            style={{
              backgroundColor: "#fed7d7",
              border: "1px solid #feb2b2",
              color: "#c53030",
              padding: "12px",
              borderRadius: "6px",
              marginBottom: "20px",
              fontSize: "14px",
            }}
          >
            {error}
          </div>
        )}

        {deploymentData && (
          <div
            style={{
              backgroundColor: "#e6fffa",
              border: "1px solid #81e6d9",
              color: "#234e52",
              padding: "12px",
              borderRadius: "6px",
              marginBottom: "20px",
              fontSize: "14px",
            }}
          >
            <strong>Deployment:</strong> {deploymentData.deploymentName}
            <br />
            <strong>Valid until:</strong>{" "}
            {deploymentData.validUntil.toLocaleDateString("en-IN", {
              year: "numeric",
              month: "short",
              day: "numeric",
              hour: "2-digit",
              minute: "2-digit",
            })}
          </div>
        )}

        {step === "id" && (
          <div>
            <label
              style={{
                display: "block",
                marginBottom: "8px",
                fontWeight: "bold",
              }}
            >
              Officer ID:
            </label>
            <input
              type="text"
              id="officerId"
              name="officerId"
              value={officerId}
              onChange={(e) => setOfficerId(e.target.value)}
              placeholder="Enter your Officer ID"
              style={{
                width: "100%",
                padding: "15px",
                border: "2px solid #e2e8f0",
                borderRadius: "8px",
                fontSize: "16px",
                transition: "border-color 0.3s",
                outline: "none",
                marginBottom: "20px",
              }}
              onFocus={(e) => (e.target.style.borderColor = "#3182ce")}
              onBlur={(e) => (e.target.style.borderColor = "#e2e8f0")}
            />
            <button
              onClick={verifyOfficerId}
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
              }}
            >
              {loading ? "Verifying..." : "Continue"}
            </button>
          </div>
        )}

        {step === "phone" && (
          <div>
            <p style={{ marginBottom: "20px", color: "#666" }}>
              Welcome, <strong>{officerData?.name}</strong> ({officerData?.rank}
              )
            </p>
            <label
              style={{
                display: "block",
                marginBottom: "8px",
                fontWeight: "bold",
                color: "#2d3748",
              }}
            >
              Phone Number:
            </label>
            <input
              type="tel"
              id="phoneNumber"
              name="phoneNumber"
              value={phoneNumber}
              onChange={(e) => setPhoneNumber(e.target.value)}
              placeholder="Enter your registered phone number"
              style={{
                width: "100%",
                padding: "15px",
                border: "2px solid #e2e8f0",
                borderRadius: "8px",
                fontSize: "16px",
                transition: "border-color 0.3s",
                outline: "none",
                marginBottom: "20px",
              }}
              onFocus={(e) => (e.target.style.borderColor = "#38a169")}
              onBlur={(e) => (e.target.style.borderColor = "#e2e8f0")}
            />
            <button
              onClick={sendVerificationSMS}
              disabled={loading}
              style={{
                width: "100%",
                padding: "15px",
                backgroundColor: loading ? "#a0aec0" : "#38a169",
                color: "white",
                border: "none",
                borderRadius: "8px",
                fontSize: "18px",
                fontWeight: "bold",
                cursor: loading ? "not-allowed" : "pointer",
                transition: "background-color 0.3s",
              }}
            >
              {loading ? "Sending..." : "Send Verification Code"}
            </button>
          </div>
        )}

        {step === "verification" && (
          <div>
            <p style={{ marginBottom: "20px", color: "#666" }}>
              Enter the 6-digit code sent to your phone
            </p>
            <label
              style={{
                display: "block",
                marginBottom: "8px",
                fontWeight: "bold",
                color: "#2d3748",
              }}
            >
              Verification Code:
            </label>
            <input
              type="text"
              id="verificationCode"
              name="verificationCode"
              value={verificationCode}
              onChange={(e) => setVerificationCode(e.target.value)}
              placeholder="Enter 6-digit code"
              maxLength={6}
              style={{
                width: "100%",
                padding: "15px",
                border: "2px solid #e2e8f0",
                borderRadius: "8px",
                fontSize: "16px",
                transition: "border-color 0.3s",
                outline: "none",
                marginBottom: "20px",
                textAlign: "center",
                letterSpacing: "2px",
              }}
              onFocus={(e) => (e.target.style.borderColor = "#d69e2e")}
              onBlur={(e) => (e.target.style.borderColor = "#e2e8f0")}
            />
            <button
              onClick={verifyCodeAndLogin}
              disabled={loading}
              style={{
                width: "100%",
                padding: "15px",
                backgroundColor: loading ? "#a0aec0" : "#d69e2e",
                color: "white",
                border: "none",
                borderRadius: "8px",
                fontSize: "18px",
                fontWeight: "bold",
                cursor: loading ? "not-allowed" : "pointer",
                transition: "background-color 0.3s",
              }}
            >
              {loading ? "Verifying..." : "Login"}
            </button>
            <button
              onClick={() => setStep("phone")}
              style={{
                width: "100%",
                padding: "8px",
                backgroundColor: "transparent",
                color: "#3182ce",
                border: "none",
                marginTop: "10px",
                cursor: "pointer",
                fontSize: "14px",
              }}
            >
              Resend Code
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default OfficerLogin;
