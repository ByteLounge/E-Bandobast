import React, { useState } from "react";
import DeploymentPlan from "./DeploymentPlan";
import RealtimeMonitor from "./RealtimeMonitor";
import RosterUpload from "./RosterUpload";
import SupervisorApproval from "./SupervisorApproval";
import HierarchyManagement from "./HierarchyManagement";
import GeofenceAlerts from "./GeofenceAlerts";
import policeLogo from "../../Emblem_of_Goa_Police.png";

const AdminDashboard: React.FC = () => {
  const [activeTab, setActiveTab] = useState("roster");

  const tabs = [
    { id: "roster", label: "👥 Officer Roster", component: <RosterUpload /> },
    {
      id: "hierarchy",
      label: "⚖️ Hierarchy Management",
      component: <HierarchyManagement />,
    },
    {
      id: "deployment",
      label: "📍 Deployment Planning",
      component: <DeploymentPlan />,
    },
    {
      id: "monitor",
      label: "📡 Real-time Monitor",
      component: <RealtimeMonitor />,
    },
    {
      id: "alerts",
      label: "🚨 Geofence Alerts",
      component: <GeofenceAlerts />,
    },
    {
      id: "approvals",
      label: "✅ Supervisor Approvals",
      component: <SupervisorApproval />,
    },
  ];

  const handleLogout = () => {
    sessionStorage.removeItem("adminSession");
    window.location.href = "/admin-login";
  };

  return (
    <div
      style={{
        minHeight: "100vh",
        backgroundColor: "#f7fafc",
        width: "100vw",
        minWidth: 0,
      }}
    >
      {/* Header */}
      <div
        style={{
          backgroundColor: "#1a365d",
          color: "white",
          padding: "20px 0",
          boxShadow: "0 2px 4px rgba(0,0,0,0.1)",
          width: "100%",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            width: "100%",
            maxWidth: 1400,
            margin: "0 auto",
            padding: "0 24px",
            boxSizing: "border-box",
            flexWrap: "wrap",
            gap: 12,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 16,
              minWidth: 0,
            }}
          >
            <img
              src={policeLogo}
              alt="Goa Police Logo"
              style={{
                width: 40,
                height: 40,
                marginRight: 16,
                borderRadius: 8,
                background: "#fff",
                flexShrink: 0,
              }}
            />
            <div style={{ minWidth: 0 }}>
              <h1
                style={{
                  margin: 0,
                  fontSize: 28,
                  fontWeight: 700,
                  color: "#f1f5f9",
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                Goa Police Admin Portal
              </h1>
              <p
                style={{
                  margin: "5px 0 0 0",
                  opacity: 0.8,
                  fontSize: 14,
                  color: "#cbd5e1",
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                Secure Administrative Control Center
              </p>
            </div>
          </div>
          <button
            onClick={handleLogout}
            style={{
              backgroundColor: "#e53e3e",
              color: "white",
              border: "none",
              padding: "10px 20px",
              borderRadius: "6px",
              cursor: "pointer",
              fontSize: "14px",
              fontWeight: "bold",
              marginLeft: 12,
              whiteSpace: "nowrap",
              flexShrink: 0,
            }}
          >
            🔓 Logout
          </button>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div
        style={{
          backgroundColor: "white",
          borderBottom: "1px solid #e2e8f0",
          padding: "0 40px",
          width: "100%",
        }}
      >
        <div style={{ display: "flex", overflowX: "auto" }}>
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              style={{
                padding: "15px 25px",
                border: "none",
                backgroundColor: "transparent",
                color: activeTab === tab.id ? "#3182ce" : "#4a5568",
                borderBottom:
                  activeTab === tab.id
                    ? "3px solid #3182ce"
                    : "3px solid transparent",
                cursor: "pointer",
                fontSize: "14px",
                fontWeight: activeTab === tab.id ? "bold" : "normal",
                whiteSpace: "nowrap",
                transition: "all 0.3s ease",
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Content Area */}
      <div
        style={{ padding: "30px 40px", width: "100%", boxSizing: "border-box" }}
      >
        {tabs.find((tab) => tab.id === activeTab)?.component}
      </div>
    </div>
  );
};

export default AdminDashboard;
