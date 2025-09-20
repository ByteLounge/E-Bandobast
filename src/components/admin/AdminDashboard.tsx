import React, { useState } from "react";
import DeploymentPlan from "./DeploymentPlan";
import RealtimeMonitor from "./RealtimeMonitor";
import RosterUpload from "./RosterUpload";
import SupervisorApproval from "./SupervisorApproval";
import HierarchyManagement from "./HierarchyManagement";
import GeofenceAlerts from "./GeofenceAlerts";
import policeLogo from "../../Emblem_of_Goa_Police.png";

const AdminDashboard: React.FC = () => {
  const [isSidebarOpen, setSidebarOpen] = useState(true);
  const [activeComponent, setActiveComponent] = useState("monitor");

  const handleLogout = () => {
    sessionStorage.removeItem("adminSession");
    window.location.href = "/admin-login";
  };

  const navItems = [
    { id: "monitor", label: "Real-time Monitor", short: "RM", component: <RealtimeMonitor /> },
    { id: "roster", label: "Officer Roster", short: "OR", component: <RosterUpload /> },
    { id: "hierarchy", label: "Hierarchy Management", short: "HM", component: <HierarchyManagement /> },
    { id: "deployment", label: "Deployment Planning", short: "DP", component: <DeploymentPlan /> },
    { id: "alerts", label: "Geofence Alerts", short: "GA", component: <GeofenceAlerts /> },
    { id: "approvals", label: "Supervisor Approvals", short: "SA", component: <SupervisorApproval /> },
  ];

  const renderComponent = () => {
    const activeItem = navItems.find(item => item.id === activeComponent);
    return activeItem ? activeItem.component : <div>Select a category</div>;
  };

  return (
    <div style={{ display: 'flex', height: '100vh', backgroundColor: '#f0f2f5' }}>
      <div
        style={{
          width: isSidebarOpen ? '250px' : '80px',
          backgroundColor: '#1a365d',
          color: 'white',
          transition: 'width 0.3s ease',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '2px 0 5px rgba(0,0,0,0.1)',
        }}
      >
        <div
          style={{
            padding: '15px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: isSidebarOpen ? 'flex-end' : 'center',
            borderBottom: '1px solid #3d5a80',
            minHeight: '60px',
          }}
        >
          <button
            onClick={() => setSidebarOpen(!isSidebarOpen)}
            style={{ background: 'none', border: 'none', color: 'white', fontSize: '24px', cursor: 'pointer' }}
          >
            {isSidebarOpen ? '‹' : '›'}
          </button>
        </div>

        <nav style={{ flex: 1, overflowY: 'auto' }}>
          {navItems.map(item => (
            <div
              key={item.id}
              onClick={() => setActiveComponent(item.id)}
              title={isSidebarOpen ? "" : item.label}
              style={{
                padding: '15px 20px',
                cursor: 'pointer',
                backgroundColor: activeComponent === item.id ? '#3d5a80' : 'transparent',
                display: 'flex',
                alignItems: 'center',
                justifyContent: isSidebarOpen ? 'flex-start' : 'center',
                borderBottom: '1px solid #3d5a80',
                whiteSpace: 'nowrap',
              }}
            >
              {isSidebarOpen ? (
                <span>{item.label}</span>
              ) : (
                <span style={{ fontSize: '16px', fontWeight: 'bold' }}>{item.short}</span>
              )}
            </div>
          ))}
        </nav>

        <div
          onClick={handleLogout}
          style={{
            padding: '20px',
            cursor: 'pointer',
            backgroundColor: '#c53030',
            textAlign: 'center',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {isSidebarOpen ? <span>Logout</span> : <span title="Logout" style={{fontWeight: 'bold'}}>LO</span>}
        </div>
      </div>

      <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
        <header style={{
          padding: '10px 20px',
          backgroundColor: 'white',
          boxShadow: '0 2px 4px rgba(0,0,0,0.1)',
          zIndex: 1,
          display: 'flex',
          alignItems: 'center',
          minHeight: '60px',
        }}>
            <img
                src={policeLogo}
                alt="Goa Police Logo"
                style={{ height: '40px', marginRight: '15px' }}
            />
           <h1 style={{ margin: 0, fontSize: '24px', color: '#1a365d' }}>Goa Police Command Center</h1>
        </header>
        <main style={{ flex: 1, height: 'calc(100vh - 80px)', backgroundColor: '#e9ecef', overflowY: 'auto' }}>
          {renderComponent()}
        </main>
      </div>
    </div>
  );
};

export default AdminDashboard;
