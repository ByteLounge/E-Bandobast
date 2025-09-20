import React, { useState, useEffect } from "react";
import { db } from "../../firebaseConfig";
import {
  collection,
  onSnapshot,
  addDoc,
  updateDoc,
  doc,
  query,
  orderBy,
  where,
  getDocs,
} from "firebase/firestore";

// Utility function to get machine IP address
const getMachineIP = async (): Promise<string> => {
  try {
    // Try to get the IP from a public API (use HTTPS)
    const response = await fetch("https://api.ipify.org?format=json");
    const data = await response.json();
    if (data.ip) {
      return data.ip;
    }
  } catch (error) {
    console.warn(
      "Could not get public IP, falling back to local network detection"
    );
  }

  // Fallback: try to detect local network IP
  try {
    const pc = new RTCPeerConnection({
      iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
    });

    return new Promise((resolve) => {
      pc.onicecandidate = (ice) => {
        if (!ice || !ice.candidate || !ice.candidate.candidate) return;
        const myIP =
          /([0-9]{1,3}(\.[0-9]{1,3}){3}|[a-f0-9]{1,4}(:[a-f0-9]{1,4}){7})/.exec(
            ice.candidate.candidate
          )?.[1];
        if (myIP) {
          pc.close();
          resolve(myIP);
        }
      };
      pc.createDataChannel("");
      pc.createOffer().then((offer) => pc.setLocalDescription(offer));

      // Fallback after 3 seconds
      setTimeout(() => {
        pc.close();
        resolve("unknown"); // Changed fallback to 'unknown'
      }, 3000);
    });
  } catch (error) {
    console.error("Error detecting IP:", error);
    return "unknown"; // Changed fallback to 'unknown'
  }
};

interface GeofenceAlert {
  id: string;
  officerId: string;
  officerName: string;
  officerRank: string;
  supervisorId?: string;
  supervisorName?: string;
  location: {
    lat: number;
    lng: number;
  };
  timestamp: string;
  status: "active" | "acknowledged" | "resolved";
  alertType: "geofence_exit";
  department: string;
}

interface Officer {
  id: string;
  name: string;
  rank: string;
  supervisorId?: string;
  hierarchyLevel: number;
}

const GeofenceAlerts: React.FC = () => {
  const [alerts, setAlerts] = useState<GeofenceAlert[]>([]);
  const [officers, setOfficers] = useState<Officer[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<"all" | "active" | "acknowledged">(
    "active"
  );

  useEffect(() => {
    // Fetch officers for reference
    fetchOfficers();

    // Listen to alerts
    const alertsQuery = query(
      collection(db, "geofence_alerts"),
      orderBy("timestamp", "desc")
    );

    const unsubscribe = onSnapshot(alertsQuery, (snapshot) => {
      const alertList: GeofenceAlert[] = [];
      snapshot.forEach((doc) => {
        const data = doc.data();
        alertList.push({
          id: doc.id,
          ...data,
        } as GeofenceAlert);
      });
      setAlerts(alertList);
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const fetchOfficers = async () => {
    try {
      const querySnapshot = await getDocs(collection(db, "officers"));
      const officerList: Officer[] = [];
      querySnapshot.forEach((doc) => {
        const data = doc.data();
        officerList.push({
          id: data.id,
          name: data.name,
          rank: data.rank,
          supervisorId: data.supervisorId,
          hierarchyLevel: data.hierarchyLevel,
        });
      });
      setOfficers(officerList);
    } catch (error) {
      console.error("Error fetching officers:", error);
    }
  };

  const acknowledgeAlert = async (alertId: string) => {
    try {
      await updateDoc(doc(db, "geofence_alerts", alertId), {
        status: "acknowledged",
        acknowledgedAt: new Date().toISOString(),
        acknowledgedBy: "admin",
      });
    } catch (error) {
      console.error("Error acknowledging alert:", error);
    }
  };

  const resolveAlert = async (alertId: string) => {
    try {
      await updateDoc(doc(db, "geofence_alerts", alertId), {
        status: "resolved",
        resolvedAt: new Date().toISOString(),
        resolvedBy: "admin",
      });
    } catch (error) {
      console.error("Error resolving alert:", error);
    }
  };

  const sendSupervisorNotification = async (alert: GeofenceAlert) => {
    if (!alert.supervisorId) return;

    const supervisor = officers.find((o) => o.id === alert.supervisorId);
    if (!supervisor) return;

    try {
      // Get supervisor's phone number from officers collection
      const supervisorQuery = query(
        collection(db, "officers"),
        where("id", "==", alert.supervisorId)
      );
      const supervisorSnapshot = await getDocs(supervisorQuery);

      if (!supervisorSnapshot.empty) {
        const supervisorData = supervisorSnapshot.docs[0].data();
        const machineIP = await getMachineIP();

        // Send SMS notification to supervisor
        await fetch("/api/send-sms", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            to: supervisorData.phoneNumber,
            message: `🚨 ${alert.officerName} left area. Access dashboard at http://${machineIP}:5173`,
          }),
        });

        console.log(`Notification sent to supervisor: ${supervisor.name}`);
      }
    } catch (error) {
      console.error("Error sending supervisor notification:", error);
    }
  };

  const testGeofenceAlert = async () => {
    // Create a test alert for demonstration
    const testAlert = {
      officerId: "TEST001",
      officerName: "Test Officer",
      officerRank: "PC",
      supervisorId: "PI001",
      supervisorName: "Test PI",
      location: {
        lat: 15.4989,
        lng: 73.8278,
      },
      timestamp: new Date().toISOString(),
      status: "active" as const,
      alertType: "geofence_exit" as const,
      department: "Test Department",
    };

    try {
      await addDoc(collection(db, "geofence_alerts"), testAlert);
    } catch (error) {
      console.error("Error creating test alert:", error);
    }
  };

  const filteredAlerts = alerts.filter((alert) => {
    if (filter === "all") return true;
    return alert.status === filter;
  });

  const getAlertColor = (status: string) => {
    switch (status) {
      case "active":
        return "#ef4444";
      case "acknowledged":
        return "#f59e0b";
      case "resolved":
        return "#10b981";
      default:
        return "#6b7280";
    }
  };

  const getAlertIcon = (status: string) => {
    switch (status) {
      case "active":
        return "🚨";
      case "acknowledged":
        return "⚠️";
      case "resolved":
        return "✅";
      default:
        return "❓";
    }
  };

  if (loading) {
    return (
      <div style={{ textAlign: "center", padding: "40px" }}>
        Loading alerts...
      </div>
    );
  }

  return (
    <div>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: "30px",
        }}
      >
        <h2>Geofence Alerts</h2>
        <div style={{ display: "flex", gap: "10px", alignItems: "center" }}>
          <button
            onClick={testGeofenceAlert}
            style={{
              padding: "8px 16px",
              backgroundColor: "#3b82f6",
              color: "white",
              border: "none",
              borderRadius: "6px",
              cursor: "pointer",
              fontSize: "12px",
            }}
          >
            Test Alert
          </button>
        </div>
      </div>

      {/* Filter Tabs */}
      <div style={{ marginBottom: "20px" }}>
        <div style={{ display: "flex", gap: "10px" }}>
          {(["all", "active", "acknowledged"] as const).map((filterType) => (
            <button
              key={filterType}
              onClick={() => setFilter(filterType)}
              style={{
                padding: "10px 20px",
                border: "2px solid #e5e7eb",
                backgroundColor: filter === filterType ? "#3b82f6" : "white",
                color: filter === filterType ? "white" : "#374151",
                borderRadius: "6px",
                cursor: "pointer",
                fontWeight: "bold",
                textTransform: "capitalize",
              }}
            >
              {filterType} (
              {
                alerts.filter(
                  (a) => filterType === "all" || a.status === filterType
                ).length
              }
              )
            </button>
          ))}
        </div>
      </div>

      {/* Alerts List */}
      <div style={{ display: "grid", gap: "15px" }}>
        {filteredAlerts.length > 0 ? (
          filteredAlerts.map((alert) => (
            <div
              key={alert.id}
              style={{
                backgroundColor: "white",
                border: `3px solid ${getAlertColor(alert.status)}`,
                borderRadius: "10px",
                padding: "20px",
                boxShadow: "0 2px 4px rgba(0,0,0,0.1)",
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
                      margin: "0 0 10px 0",
                      color: getAlertColor(alert.status),
                    }}
                  >
                    {getAlertIcon(alert.status)} Geofence Exit Alert
                  </h3>
                  <div style={{ fontSize: "16px", marginBottom: "10px" }}>
                    <strong>{alert.officerName}</strong> ({alert.officerRank})
                    <br />
                    <small style={{ color: "#666" }}>
                      Officer ID: {alert.officerId} | Department:{" "}
                      {alert.department}
                    </small>
                  </div>
                  {alert.supervisorName && (
                    <div
                      style={{
                        fontSize: "14px",
                        color: "#666",
                        marginBottom: "10px",
                      }}
                    >
                      Supervisor: {alert.supervisorName}
                    </div>
                  )}
                </div>
                <div
                  style={{
                    padding: "5px 12px",
                    backgroundColor: getAlertColor(alert.status),
                    color: "white",
                    borderRadius: "20px",
                    fontSize: "12px",
                    fontWeight: "bold",
                    textTransform: "uppercase",
                  }}
                >
                  {alert.status}
                </div>
              </div>

              <div style={{ marginBottom: "15px", fontSize: "14px" }}>
                <div style={{ marginBottom: "5px" }}>
                  <strong>Time:</strong>{" "}
                  {new Date(alert.timestamp).toLocaleString()}
                </div>
                <div style={{ marginBottom: "5px" }}>
                  <strong>Location:</strong> {alert.location.lat.toFixed(6)},{" "}
                  {alert.location.lng.toFixed(6)}
                </div>
                <div>
                  <strong>Alert Type:</strong> Officer left assigned geofence
                  area
                </div>
              </div>

              {alert.status === "active" && (
                <div style={{ display: "flex", gap: "10px" }}>
                  <button
                    onClick={() => acknowledgeAlert(alert.id)}
                    style={{
                      padding: "8px 16px",
                      backgroundColor: "#f59e0b",
                      color: "white",
                      border: "none",
                      borderRadius: "6px",
                      cursor: "pointer",
                      fontSize: "14px",
                    }}
                  >
                    Acknowledge
                  </button>
                  <button
                    onClick={() => resolveAlert(alert.id)}
                    style={{
                      padding: "8px 16px",
                      backgroundColor: "#10b981",
                      color: "white",
                      border: "none",
                      borderRadius: "6px",
                      cursor: "pointer",
                      fontSize: "14px",
                    }}
                  >
                    Resolve
                  </button>
                  <button
                    onClick={() => sendSupervisorNotification(alert)}
                    style={{
                      padding: "8px 16px",
                      backgroundColor: "#6366f1",
                      color: "white",
                      border: "none",
                      borderRadius: "6px",
                      cursor: "pointer",
                      fontSize: "14px",
                    }}
                  >
                    Notify Supervisor
                  </button>
                </div>
              )}

              {alert.status === "acknowledged" && (
                <div style={{ display: "flex", gap: "10px" }}>
                  <button
                    onClick={() => resolveAlert(alert.id)}
                    style={{
                      padding: "8px 16px",
                      backgroundColor: "#10b981",
                      color: "white",
                      border: "none",
                      borderRadius: "6px",
                      cursor: "pointer",
                      fontSize: "14px",
                    }}
                  >
                    Resolve
                  </button>
                </div>
              )}
            </div>
          ))
        ) : (
          <div
            style={{
              textAlign: "center",
              padding: "40px",
              backgroundColor: "white",
              borderRadius: "10px",
              border: "2px dashed #d1d5db",
            }}
          >
            <h3 style={{ color: "#6b7280", margin: "0 0 10px 0" }}>
              No {filter} alerts
            </h3>
            <p style={{ color: "#9ca3af", margin: 0 }}>
              {filter === "active"
                ? "All officers are within their assigned areas."
                : `No ${filter} alerts to display.`}
            </p>
          </div>
        )}
      </div>

      {/* Alert Statistics */}
      <div
        style={{
          marginTop: "30px",
          padding: "20px",
          backgroundColor: "white",
          borderRadius: "10px",
          border: "1px solid #e5e7eb",
        }}
      >
        <h3 style={{ marginBottom: "15px" }}>Alert Statistics</h3>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
            gap: "15px",
          }}
        >
          <div style={{ textAlign: "center" }}>
            <div
              style={{ fontSize: "24px", fontWeight: "bold", color: "#ef4444" }}
            >
              {alerts.filter((a) => a.status === "active").length}
            </div>
            <div style={{ fontSize: "14px", color: "#666" }}>Active Alerts</div>
          </div>
          <div style={{ textAlign: "center" }}>
            <div
              style={{ fontSize: "24px", fontWeight: "bold", color: "#f59e0b" }}
            >
              {alerts.filter((a) => a.status === "acknowledged").length}
            </div>
            <div style={{ fontSize: "14px", color: "#666" }}>Acknowledged</div>
          </div>
          <div style={{ textAlign: "center" }}>
            <div
              style={{ fontSize: "24px", fontWeight: "bold", color: "#10b981" }}
            >
              {alerts.filter((a) => a.status === "resolved").length}
            </div>
            <div style={{ fontSize: "14px", color: "#666" }}>Resolved</div>
          </div>
          <div style={{ textAlign: "center" }}>
            <div
              style={{ fontSize: "24px", fontWeight: "bold", color: "#6b7280" }}
            >
              {alerts.length}
            </div>
            <div style={{ fontSize: "14px", color: "#666" }}>Total Alerts</div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default GeofenceAlerts;
