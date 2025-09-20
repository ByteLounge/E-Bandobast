import React, { useState, useEffect } from "react";
import { db } from "../../firebaseConfig";
import {
  collection,
  onSnapshot,
  doc,
  updateDoc,
  QueryDocumentSnapshot,
  query,
  where,
  getDocs,
} from "firebase/firestore";

interface LogOffRequest {
  id: string;
  officerId: string;
  officerName: string;
  requestTime: Date;
  status: string;
}

const SupervisorApproval: React.FC = () => {
  const [requests, setRequests] = useState<LogOffRequest[]>([]);

  useEffect(() => {
    const unsubscribe = onSnapshot(
      collection(db, "log_off_requests"),
      (snapshot) => {
        const newRequests: LogOffRequest[] = [];
        snapshot.forEach((doc: QueryDocumentSnapshot) => {
          const data = doc.data();
          if (data.status === "pending") {
            newRequests.push({
              id: doc.id,
              officerId: data.officerId,
              officerName: data.officerName,
              requestTime: data.requestTime.toDate(),
              status: data.status,
            });
          }
        });
        setRequests(newRequests);
      }
    );

    return () => unsubscribe();
  }, []);

  const handleApproval = async (
    requestId: string,
    officerId: string,
    newStatus: "approved" | "denied"
  ) => {
    const requestRef = doc(db, "log_off_requests", requestId);

    try {
      // Update the request status
      await updateDoc(requestRef, { status: newStatus });

      if (newStatus === "approved") {
        // Find and update officer in officers collection
        const officersQuery = query(
          collection(db, "officers"),
          where("id", "==", officerId)
        );
        const officersSnapshot = await getDocs(officersQuery);

        if (!officersSnapshot.empty) {
          const officerDoc = officersSnapshot.docs[0];
          await updateDoc(doc(db, "officers", officerDoc.id), {
            currentDeployment: null,
            deploymentStatus: "off-duty",
            lastLoggedOffAt: new Date().toISOString(),
          });
        }

        // Update officer_locations to off-duty
        try {
          await updateDoc(doc(db, "officer_locations", officerId), {
            status: "Off-Duty",
            lastUpdate: new Date(),
          });
        } catch (error) {
          console.log("Officer location record not found, creating new one");
        }

        // Remove from any active deployments
        const deploymentsQuery = query(
          collection(db, "officer_deployments"),
          where("officerId", "==", officerId),
          where("isActive", "==", true)
        );
        const deploymentsSnapshot = await getDocs(deploymentsQuery);

        for (const deploymentDoc of deploymentsSnapshot.docs) {
          await updateDoc(doc(db, "officer_deployments", deploymentDoc.id), {
            status: "logged-off",
            isActive: false,
            loggedOffAt: new Date().toISOString(),
          });
        }
      } else {
        // If denied, keep officer on duty
        try {
          await updateDoc(doc(db, "officer_locations", officerId), {
            status: "On-Duty",
            lastUpdate: new Date(),
          });
        } catch (error) {
          console.log("Officer location record not found");
        }
      }

      alert(`Request has been ${newStatus}.`);
    } catch (error) {
      console.error(`Error updating status: `, error);
      alert("Failed to update status.");
    }
  };

  return (
    <div style={{ padding: "20px" }}>
      <h2 style={{ color: "#1a365d", marginBottom: "20px" }}>
        ✅ Supervisor Approval for Log-Off Requests
      </h2>
      {requests.length === 0 ? (
        <div
          style={{
            backgroundColor: "#f0f8ff",
            border: "1px solid #bee3f8",
            borderRadius: "8px",
            padding: "20px",
            textAlign: "center",
            color: "#2b6cb0",
          }}
        >
          <p style={{ margin: 0, fontSize: "16px" }}>
            📋 No pending log-off requests.
          </p>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "15px" }}>
          {requests.map((req) => (
            <div
              key={req.id}
              style={{
                backgroundColor: "white",
                border: "2px solid #e2e8f0",
                borderRadius: "12px",
                padding: "20px",
                boxShadow: "0 2px 8px rgba(0,0,0,0.06)",
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "flex-start",
                  marginBottom: "15px",
                }}
              >
                <div>
                  <h3
                    style={{
                      margin: "0 0 8px 0",
                      color: "#1a365d",
                      fontSize: "18px",
                    }}
                  >
                    👮‍♂️ {req.officerName}
                  </h3>
                  <p
                    style={{
                      margin: "0 0 5px 0",
                      color: "#666",
                      fontSize: "14px",
                    }}
                  >
                    <strong>Officer ID:</strong> {req.officerId}
                  </p>
                  <p
                    style={{
                      margin: "0",
                      color: "#666",
                      fontSize: "14px",
                    }}
                  >
                    <strong>Request Time:</strong>{" "}
                    {req.requestTime.toLocaleString()}
                  </p>
                </div>
                <div
                  style={{
                    backgroundColor: "#fef3c7",
                    color: "#92400e",
                    padding: "6px 12px",
                    borderRadius: "20px",
                    fontSize: "12px",
                    fontWeight: "bold",
                  }}
                >
                  PENDING
                </div>
              </div>

              <div style={{ display: "flex", gap: "10px" }}>
                <button
                  onClick={() =>
                    handleApproval(req.id, req.officerId, "approved")
                  }
                  style={{
                    backgroundColor: "#10b981",
                    color: "white",
                    border: "none",
                    padding: "12px 24px",
                    borderRadius: "8px",
                    cursor: "pointer",
                    fontSize: "14px",
                    fontWeight: "bold",
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                  }}
                >
                  ✅ Approve Log-Off
                </button>
                <button
                  onClick={() =>
                    handleApproval(req.id, req.officerId, "denied")
                  }
                  style={{
                    backgroundColor: "#ef4444",
                    color: "white",
                    border: "none",
                    padding: "12px 24px",
                    borderRadius: "8px",
                    cursor: "pointer",
                    fontSize: "14px",
                    fontWeight: "bold",
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                  }}
                >
                  ❌ Deny Request
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default SupervisorApproval;
