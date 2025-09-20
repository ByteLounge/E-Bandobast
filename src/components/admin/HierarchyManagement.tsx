import React, { useState, useEffect } from "react";
import { db } from "../../firebaseConfig";
import {
  collection,
  getDocs,
  updateDoc,
  doc,
  query,
  orderBy,
} from "firebase/firestore";

const POLICE_RANKS = {
  SP: { level: 5, name: "Superintendent of Police", color: "#9f1239" },
  DYSP: { level: 4, name: "Deputy Superintendent of Police", color: "#be185d" },
  PI: { level: 3, name: "Police Inspector", color: "#c2410c" },
  PSI: { level: 2, name: "Police Sub-Inspector", color: "#ca8a04" },
  PC: { level: 1, name: "Police Constable", color: "#16a34a" },
} as const;

interface Officer {
  id: string;
  docId: string;
  name: string;
  rank: keyof typeof POLICE_RANKS;
  department: string;
  phoneNumber: string;
  supervisorId?: string;
  hierarchyLevel: number;
  isActive: boolean;
}

const HierarchyManagement: React.FC = () => {
  const [officers, setOfficers] = useState<Officer[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedOfficer, setSelectedOfficer] = useState<Officer | null>(null);
  const [potentialSupervisors, setPotentialSupervisors] = useState<Officer[]>(
    []
  );
  const [updating, setUpdating] = useState(false);
  const [openRank, setOpenRank] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");

  useEffect(() => {
    fetchOfficers();
  }, []);

  const fetchOfficers = async () => {
    try {
      const q = query(
        collection(db, "officers"),
        orderBy("hierarchyLevel", "desc")
      );
      const querySnapshot = await getDocs(q);

      const officerList: Officer[] = [];
      querySnapshot.forEach((doc) => {
        const data = doc.data();
        officerList.push({
          docId: doc.id,
          id: data.id,
          name: data.name,
          rank: data.rank,
          department: data.department,
          phoneNumber: data.phoneNumber,
          supervisorId: data.supervisorId,
          hierarchyLevel: data.hierarchyLevel,
          isActive: data.isActive || false,
        });
      });

      setOfficers(officerList);
    } catch (error) {
      console.error("Error fetching officers:", error);
    }
    setLoading(false);
  };

  const selectOfficer = (officer: Officer) => {
    setSelectedOfficer(officer);

    const supervisors = officers.filter(
      (o) =>
        o.hierarchyLevel > officer.hierarchyLevel &&
        o.id !== officer.id &&
        o.isActive
    );
    setPotentialSupervisors(supervisors);
  };

  const updateHierarchy = async (supervisorId: string) => {
    if (!selectedOfficer) return;

    setUpdating(true);
    try {
      await updateDoc(doc(db, "officers", selectedOfficer.docId), {
        supervisorId: supervisorId || null,
      });

      setOfficers((prev) =>
        prev.map((officer) =>
          officer.docId === selectedOfficer.docId
            ? { ...officer, supervisorId: supervisorId || undefined }
            : officer
        )
      );

      setSelectedOfficer(null);
      setPotentialSupervisors([]);
    } catch (error) {
      console.error("Error updating hierarchy:", error);
    }
    setUpdating(false);
  };

  const getSubordinates = (supervisorId: string) => {
    return officers.filter((officer) => officer.supervisorId === supervisorId);
  };

  const getSupervisorName = (supervisorId?: string) => {
    if (!supervisorId) return "No Supervisor";
    const supervisor = officers.find((o) => o.id === supervisorId);
    return supervisor ? `${supervisor.name} (${supervisor.rank})` : "Unknown";
  };

  const toggleRank = (rank: string) => {
    setOpenRank(openRank === rank ? null : rank);
  };

  const filteredOfficers = officers.filter((officer) =>
    officer.name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const getOfficersByRank = (rank: keyof typeof POLICE_RANKS) => {
    return filteredOfficers.filter((officer) => officer.rank === rank);
  };

  if (loading) {
    return (
      <div style={{ textAlign: "center", padding: "40px" }}>
        Loading hierarchy...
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
          marginBottom: "20px",
        }}
      >
        <h2>Police Hierarchy Management</h2>
        <div style={{ fontSize: "14px", color: "#666" }}>
          Total Officers: {officers.length} | Active:{" "}
          {officers.filter((o) => o.isActive).length}
        </div>
      </div>

      <div style={{ marginBottom: "20px" }}>
        <input
          type="text"
          placeholder="Search officers by name..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          style={{
            width: "100%",
            padding: "12px",
            borderRadius: "8px",
            border: "1px solid #ccc",
            fontSize: "16px",
          }}
        />
      </div>

      <div style={{ marginBottom: "30px" }}>
        <div style={{ display: "grid", gap: "10px" }}>
          {Object.entries(POLICE_RANKS)
            .sort(([, a], [, b]) => b.level - a.level)
            .map(([rank, info]) => {
              const rankOfficers = getOfficersByRank(
                rank as keyof typeof POLICE_RANKS
              );
              const isOpen = openRank === rank || searchTerm.length > 0;

              if (searchTerm.length > 0 && rankOfficers.length === 0) {
                return null;
              }

              return (
                <div
                  key={rank}
                  style={{
                    backgroundColor: "white",
                    border: `2px solid ${info.color}`,
                    borderRadius: "8px",
                    overflow: "hidden",
                  }}
                >
                  <div
                    onClick={() => toggleRank(rank)}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      padding: "15px 20px",
                      cursor: "pointer",
                      backgroundColor: isOpen ? info.color : "transparent",
                      color: isOpen ? "white" : info.color,
                      transition: "all 0.3s",
                    }}
                  >
                    <h4 style={{ margin: 0, fontSize: "18px" }}>
                      {rank} - {info.name}
                    </h4>
                    <span
                      style={{
                        backgroundColor: isOpen
                          ? "rgba(255, 255, 255, 0.2)"
                          : info.color,
                        color: "white",
                        padding: "5px 12px",
                        borderRadius: "20px",
                        fontSize: "12px",
                        fontWeight: "bold",
                      }}
                    >
                      {rankOfficers.length} Officers {isOpen ? "▲" : "▼"}
                    </span>
                  </div>

                  {isOpen && (
                    <div style={{ padding: "20px" }}>
                      {rankOfficers.length > 0 ? (
                        <div style={{ display: "grid", gap: "10px" }}>
                          {rankOfficers.map((officer) => (
                            <div
                              key={officer.id}
                              style={{
                                backgroundColor: "#f8f9fa",
                                padding: "12px",
                                borderRadius: "6px",
                                border: "1px solid #e9ecef",
                                cursor: "pointer",
                                transition: "all 0.2s",
                              }}
                              onClick={() => selectOfficer(officer)}
                            >
                              <div
                                style={{
                                  display: "flex",
                                  justifyContent: "space-between",
                                  alignItems: "center",
                                }}
                              >
                                <div>
                                  <strong>{officer.name}</strong> (ID:{" "}
                                  {officer.id})
                                  <br />
                                  <small style={{ color: "#666" }}>
                                    Supervisor:{" "}
                                    {getSupervisorName(officer.supervisorId)}
                                  </small>
                                </div>
                                <div style={{ textAlign: "right" }}>
                                  <div
                                    style={{
                                      width: "10px",
                                      height: "10px",
                                      borderRadius: "50%",
                                      backgroundColor: officer.isActive
                                        ? "#10b981"
                                        : "#ef4444",
                                      margin: "0 0 5px auto",
                                    }}
                                  />
                                  <small style={{ color: "#666" }}>
                                    {getSubordinates(officer.id).length}{" "}
                                    subordinates
                                  </small>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p
                          style={{
                            color: "#666",
                            fontStyle: "italic",
                            margin: 0,
                          }}
                        >
                          No officers in this rank
                        </p>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
        </div>
      </div>

      {selectedOfficer && (
        <div
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: "rgba(0,0,0,0.5)",
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            zIndex: 1000,
          }}
        >
          <div
            style={{
              backgroundColor: "white",
              padding: "30px",
              borderRadius: "10px",
              width: "90%",
              maxWidth: "500px",
              maxHeight: "80vh",
              overflowY: "auto",
            }}
          >
            <h3>Assign Supervisor</h3>
            <div
              style={{
                marginBottom: "20px",
                padding: "15px",
                backgroundColor: "#f8f9fa",
                borderRadius: "6px",
              }}
            >
              <strong>{selectedOfficer.name}</strong> ({selectedOfficer.rank})
              <br />
              <small>
                Current Supervisor:{" "}
                {getSupervisorName(selectedOfficer.supervisorId)}
              </small>
            </div>

            <div style={{ marginBottom: "20px" }}>
              <h4>Available Supervisors:</h4>
              {potentialSupervisors.length > 0 ? (
                <div style={{ display: "grid", gap: "10px" }}>
                  {potentialSupervisors.map((supervisor) => (
                    <button
                      key={supervisor.id}
                      onClick={() => updateHierarchy(supervisor.id)}
                      disabled={updating}
                      style={{
                        padding: "12px",
                        border: "1px solid #ddd",
                        borderRadius: "6px",
                        backgroundColor: "white",
                        cursor: "pointer",
                        textAlign: "left",
                        transition: "all 0.2s",
                      }}
                    >
                      <strong>{supervisor.name}</strong> ({supervisor.rank})
                      <br />
                      <small style={{ color: "#666" }}>
                        {supervisor.department}
                      </small>
                    </button>
                  ))}
                </div>
              ) : (
                <p style={{ color: "#666", fontStyle: "italic" }}>
                  No available supervisors (officers with higher rank)
                </p>
              )}
            </div>

            <div
              style={{
                display: "flex",
                gap: "10px",
                justifyContent: "flex-end",
              }}
            >
              <button
                onClick={() => updateHierarchy("")}
                disabled={updating}
                style={{
                  padding: "10px 20px",
                  backgroundColor: "#fbbf24",
                  color: "white",
                  border: "none",
                  borderRadius: "6px",
                  cursor: "pointer",
                }}
              >
                Remove Supervisor
              </button>
              <button
                onClick={() => {
                  setSelectedOfficer(null);
                  setPotentialSupervisors([]);
                }}
                disabled={updating}
                style={{
                  padding: "10px 20px",
                  backgroundColor: "#6b7280",
                  color: "white",
                  border: "none",
                  borderRadius: "6px",
                  cursor: "pointer",
                }}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default HierarchyManagement;
