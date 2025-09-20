import React, { useState, useCallback, useEffect, useRef } from "react";
import { GoogleMap, Polygon } from "@react-google-maps/api";
import { db } from "../../firebaseConfig";
import {
  collection,
  addDoc,
  getDocs,
  updateDoc,
  doc,
} from "firebase/firestore";

// Utility function to get machine IP address
const getMachineIP = async (): Promise<string> => {
  const hostname = window.location.hostname;

  if (hostname && hostname !== "0.0.0.0") {
    return hostname;
  }

  // Fetch public IP dynamically
  try {
    const response = await fetch("https://api.ipify.org?format=json");
    if (!response.ok) throw new Error("Failed to fetch IP");
    const data = await response.json();
    return data.ip;
  } catch (error) {
    console.error("Could not fetch public IP:", error);
    return "unknown";
  }
};

const containerStyle = {
  width: "100%",
  height: "400px",
};

const center = {
  lat: 15.4989,
  lng: 73.8278,
};

// Police hierarchy with proper ordering
const POLICE_RANKS = {
  SP: { level: 5, name: "Superintendent of Police", color: "#8b5cf6" },
  DYSP: { level: 4, name: "Deputy Superintendent of Police", color: "#6366f1" },
  PI: { level: 3, name: "Police Inspector", color: "#3b82f6" },
  PSI: { level: 2, name: "Police Sub-Inspector", color: "#10b981" },
  PC: { level: 1, name: "Police Constable", color: "#f59e0b" },
} as const;

interface Officer {
  docId: string;
  id: string;
  name: string;
  rank: keyof typeof POLICE_RANKS;
  department: string;
  phoneNumber: string;
  isActive: boolean;
  hierarchyLevel: number;
}

const DeploymentPlan: React.FC = () => {
  const [path, setPath] = useState<google.maps.LatLngLiteral[]>([]);
  const [officers, setOfficers] = useState<Officer[]>([]);
  const [selectedOfficers, setSelectedOfficers] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [officersLoading, setOfficersLoading] = useState(true);
  const [officersError, setOfficersError] = useState<string>("");
  const [deploymentName, setDeploymentName] = useState("");
  const [deploymentDuration, setDeploymentDuration] = useState(24); // hours
  const [step, setStep] = useState<"polygon" | "officers" | "confirm">(
    "polygon"
  );
  const [map, setMap] = useState<google.maps.Map | null>(null);
  const locationInputRef = useRef<HTMLInputElement>(null);
  const [isGoogleMapsReady, setIsGoogleMapsReady] = useState(false);

  // Check if Google Maps libraries are loaded
  useEffect(() => {
    const checkGoogleMaps = () => {
      if (
        window.google?.maps?.places?.Autocomplete && // Use Autocomplete for legacy
        window.google?.maps?.geometry
      ) {
        setIsGoogleMapsReady(true);
      } else {
        setTimeout(checkGoogleMaps, 100);
      }
    };
    checkGoogleMaps();
  }, []);

  // Initialize the legacy Autocomplete
  useEffect(() => {
    if (isGoogleMapsReady && locationInputRef.current && map) {
      const autocomplete = new google.maps.places.Autocomplete(
        locationInputRef.current,
        {
          fields: ["geometry.location", "name"],
          types: ["geocode"],
        }
      );

      autocomplete.bindTo("bounds", map);

      autocomplete.addListener("place_changed", () => {
        const place = autocomplete.getPlace();
        if (place.geometry && place.geometry.location) {
          const location = place.geometry.location;
          setPath((currentPath) => [
            ...currentPath,
            { lat: location.lat(), lng: location.lng() },
          ]);
          if (map) {
            map.panTo(location);
            map.setZoom(15);
          }
        }
      });

      return () => {
        if (window.google) {
          google.maps.event.clearInstanceListeners(autocomplete);
        }
      };
    }
  }, [isGoogleMapsReady, map]);

  useEffect(() => {
    fetchOfficers();
  }, []);

  const fetchOfficers = async () => {
    setOfficersLoading(true);
    setOfficersError("");
    try {
      const querySnapshot = await getDocs(collection(db, "officers"));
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
          isActive: data.isActive || false,
          hierarchyLevel: data.hierarchyLevel,
        });
      });

      officerList.sort((a, b) => {
        if (a.hierarchyLevel !== b.hierarchyLevel) {
          return b.hierarchyLevel - a.hierarchyLevel;
        }
        return a.name.localeCompare(b.name);
      });

      setOfficers(officerList);

      if (officerList.length === 0) {
        setOfficersError(
          "No officers found in the database. Please upload officer roster first."
        );
      }
    } catch (error) {
      setOfficersError(
        "Failed to load officers. Please check your connection and try again."
      );
    } finally {
      setOfficersLoading(false);
    }
  };

  const getOfficersByRank = () => {
    const grouped: Record<keyof typeof POLICE_RANKS, Officer[]> = {
      SP: [],
      DYSP: [],
      PI: [],
      PSI: [],
      PC: [],
    };

    officers.forEach((officer) => {
      if (grouped[officer.rank]) {
        grouped[officer.rank].push(officer);
      }
    });

    return grouped;
  };

  const onMapClick = useCallback(
    (e: google.maps.MapMouseEvent) => {
      if (e.latLng && step === "polygon") {
        setPath((currentPath) => [
          ...currentPath,
          { lat: e.latLng!.lat(), lng: e.latLng!.lng() },
        ]);
      }
    },
    [step]
  );

  const handleClearPolygon = () => {
    setPath([]);
    setStep("polygon");
  };

  const handleOfficerSelection = (officerId: string) => {
    setSelectedOfficers((prev) => {
      const newSelection = prev.includes(officerId)
        ? prev.filter((id) => id !== officerId)
        : [...prev, officerId];
      return newSelection;
    });
  };

  const generateDeploymentToken = () => {
    return Math.random().toString(36).substring(2, 10).toUpperCase();
  };

  const sendDeploymentSMS = async (
    officer: Officer,
    deploymentToken: string
  ) => {
    try {
      const loginLink = `${window.location.origin}/ol?t=${deploymentToken}`;

      const response = await fetch("/api/send-sms", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          to: officer.phoneNumber,
          message: `Deployment login link: ${loginLink}`,
        }),
      });

      if (!response.ok) {
        const errorBody = await response.text();
        throw new Error(`Failed to send SMS: ${response.status} ${errorBody}`);
      }

      return true;
    } catch (error) {
      console.error("SMS sending error:", error);
      return false;
    }
  };

  const handleDeployOfficers = async () => {
    if (path.length < 3) {
      alert("Please draw a valid polygon with at least 3 points.");
      return;
    }

    if (selectedOfficers.length === 0) {
      alert("Please select at least one officer to deploy.");
      return;
    }

    if (!deploymentName.trim()) {
      alert("Please enter a deployment name.");
      return;
    }

    setLoading(true);

    try {
      const now = new Date();
      const validUntil = new Date(
        now.getTime() + deploymentDuration * 60 * 60 * 1000
      );

      const deploymentRef = await addDoc(collection(db, "deployment_plans"), {
        name: deploymentName,
        area: path,
        createdAt: now,
        validUntil: validUntil,
        deployedOfficers: selectedOfficers,
        status: "active",
        createdBy: "admin",
      });

      let smsSuccessCount = 0;

      for (const officerId of selectedOfficers) {
        const officer = officers.find((o) => o.id === officerId);
        if (!officer) continue;

        const deploymentToken = generateDeploymentToken();

        try {
          await addDoc(collection(db, "officer_deployments"), {
            officerId: officer.id,
            officerName: officer.name,
            officerRank: officer.rank,
            deploymentId: deploymentRef.id,
            deploymentName: deploymentName,
            deploymentToken: deploymentToken,
            area: path,
            validFrom: now,
            validUntil: validUntil,
            status: "deployed",
            isActive: true,
            createdAt: now,
          });

          await updateDoc(doc(db, "officers", officer.docId), {
            currentDeployment: deploymentRef.id,
            deploymentStatus: "deployed",
            lastDeployedAt: now,
          });

          const smsSuccess = await sendDeploymentSMS(officer, deploymentToken);
          if (smsSuccess) {
            smsSuccessCount++;
          }
        } catch (error) {
          // Error deploying officer, already logged in catch
        }
      }

      alert(
        `Deployment successful!\n${selectedOfficers.length} officers deployed.\n${smsSuccessCount} SMS notifications sent.`
      );

      setPath([]);
      setSelectedOfficers([]);
      setDeploymentName("");
      setStep("polygon");
    } catch (error) {
      alert("Failed to create deployment. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleNextStep = () => {
    if (step === "polygon" && path.length >= 3) {
      setStep("officers");
    } else if (step === "officers" && selectedOfficers.length > 0) {
      setStep("confirm");
    }
  };

  const handlePreviousStep = () => {
    if (step === "officers") {
      setStep("polygon");
    } else if (step === "confirm") {
      setStep("officers");
    }
  };

  const onMapLoad = (mapInstance: google.maps.Map) => {
    setMap(mapInstance);
  };

  const groupedOfficers = getOfficersByRank();

  if (!isGoogleMapsReady) {
    return (
      <div style={{ padding: "20px", textAlign: "center" }}>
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
        <h2 style={{ color: "#1a365d" }}>Loading Deployment System...</h2>
        <p style={{ color: "#666" }}>
          Please wait while we load the Google Maps libraries.
        </p>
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
    <div style={{ padding: "20px" }}>
      <h2>🚨 Officer Deployment System</h2>

      <div style={{ marginBottom: "20px", display: "flex", gap: "10px" }}>
        <div
          style={{
            padding: "8px 16px",
            backgroundColor: step === "polygon" ? "#3182ce" : "#e2e8f0",
            color: step === "polygon" ? "white" : "#666",
            borderRadius: "20px",
            fontSize: "14px",
          }}
        >
          1. Draw Area
        </div>
        <div
          style={{
            padding: "8px 16px",
            backgroundColor: step === "officers" ? "#3182ce" : "#e2e8f0",
            color: step === "officers" ? "white" : "#666",
            borderRadius: "20px",
            fontSize: "14px",
          }}
        >
          2. Select Officers
        </div>
        <div
          style={{
            padding: "8px 16px",
            backgroundColor: step === "confirm" ? "#3182ce" : "#e2e8f0",
            color: step === "confirm" ? "white" : "#666",
            borderRadius: "20px",
            fontSize: "14px",
          }}
        >
          3. Deploy
        </div>
      </div>

      {step === "polygon" && (
        <div>
          <div style={{ marginBottom: "20px" }}>
            <h3 style={{ marginBottom: "10px" }}>📍 Deployment Location</h3>
            <input
              ref={locationInputRef}
              id="deploymentLocation"
              name="deploymentLocation"
              type="text"
              placeholder="Search for a deployment location"
              style={{
                width: "100%",
                padding: "12px",
                borderRadius: "8px",
                border: "1px solid #ccc",
                fontSize: "16px",
              }}
              disabled={!isGoogleMapsReady}
            />
          </div>

          <p>📍 Click on the map to draw the operational area polygon.</p>
          <GoogleMap
            mapContainerStyle={containerStyle}
            center={center}
            zoom={12}
            onClick={onMapClick}
            onLoad={onMapLoad}
            options={{
              mapId: "goa-police-map",
            }}
          >
            {path.length > 0 && (
              <Polygon
                paths={path}
                editable={true}
                draggable={true}
                options={{
                  fillColor: "#3182ce",
                  fillOpacity: 0.2,
                  strokeColor: "#3182ce",
                  strokeWeight: 2,
                }}
              />
            )}
          </GoogleMap>
          <div style={{ marginTop: "15px", display: "flex", gap: "10px" }}>
            <button
              onClick={handleClearPolygon}
              style={{
                padding: "10px 20px",
                backgroundColor: "#e53e3e",
                color: "white",
                border: "none",
                borderRadius: "6px",
                cursor: "pointer",
              }}
            >
              Clear Polygon
            </button>
            <button
              onClick={handleNextStep}
              disabled={path.length < 3}
              style={{
                padding: "10px 20px",
                backgroundColor: path.length >= 3 ? "#10b981" : "#a0aec0",
                color: "white",
                border: "none",
                borderRadius: "6px",
                cursor: path.length >= 3 ? "pointer" : "not-allowed",
              }}
            >
              Next: Select Officers ({path.length} points)
            </button>
          </div>
        </div>
      )}

      {step === "officers" && (
        <div>
          <div style={{ marginBottom: "20px" }}>
            <label
              style={{
                display: "block",
                marginBottom: "8px",
                fontWeight: "bold",
              }}
            >
              Deployment Name:
            </label>
            <input
              type="text"
              id="deploymentName"
              name="deploymentName"
              value={deploymentName}
              onChange={(e) => setDeploymentName(e.target.value)}
              placeholder="Enter deployment name (e.g., Market Area Patrol)"
              style={{
                width: "100%",
                padding: "12px",
                border: "1px solid #ccc",
                borderRadius: "6px",
                fontSize: "16px",
              }}
            />
          </div>

          <div style={{ marginBottom: "20px" }}>
            <label
              style={{
                display: "block",
                marginBottom: "8px",
                fontWeight: "bold",
              }}
            >
              Deployment Duration:
            </label>
            <select
              id="deploymentDuration"
              name="deploymentDuration"
              value={deploymentDuration}
              onChange={(e) => setDeploymentDuration(parseInt(e.target.value))}
              style={{
                padding: "12px",
                fontSize: "16px",
                border: "1px solid #ccc",
                borderRadius: "6px",
              }}
            >
              <option value={8}>8 hours</option>
              <option value={12}>12 hours</option>
              <option value={24}>24 hours (1 day)</option>
              <option value={48}>48 hours (2 days)</option>
            </select>
          </div>

          <h3>
            👮‍♀️ Select Officers to Deploy ({selectedOfficers.length} selected)
          </h3>

          {officersLoading && (
            <div
              style={{
                padding: "40px",
                textAlign: "center",
                backgroundColor: "#f8f9fa",
                borderRadius: "8px",
                border: "1px solid #e9ecef",
              }}
            >
              <p>Loading officers...</p>
            </div>
          )}

          {!officersLoading && officersError && (
            <div
              style={{
                padding: "20px",
                backgroundColor: "#f8d7da",
                borderRadius: "8px",
                border: "1px solid #f5c6cb",
                color: "#721c24",
                marginBottom: "20px",
              }}
            >
              <p>
                <strong>Error:</strong> {officersError}
              </p>
              <button
                onClick={fetchOfficers}
                style={{
                  marginTop: "10px",
                  padding: "8px 16px",
                  backgroundColor: "#dc3545",
                  color: "white",
                  border: "none",
                  borderRadius: "4px",
                  cursor: "pointer",
                }}
              >
                Retry Loading Officers
              </button>
            </div>
          )}

          {!officersLoading && !officersError && officers.length > 0 && (
            <div style={{ marginBottom: "20px" }}>
              <div
                style={{
                  marginBottom: "10px",
                  padding: "8px",
                  backgroundColor: "#e6f3ff",
                  borderRadius: "4px",
                }}
              >
                <small style={{ color: "#0066cc", fontWeight: "bold" }}>
                  💡 Click on officers to select/deselect them for deployment
                </small>
              </div>

              {Object.entries(POLICE_RANKS).map(([rankCode, rankInfo]) => {
                const rankOfficers =
                  groupedOfficers[rankCode as keyof typeof POLICE_RANKS];

                if (rankOfficers.length === 0) return null;

                return (
                  <div
                    key={rankCode}
                    style={{
                      marginBottom: "25px",
                      border: "2px solid #e2e8f0",
                      borderRadius: "12px",
                      overflow: "hidden",
                    }}
                  >
                    <div
                      style={{
                        backgroundColor: rankInfo.color,
                        color: "white",
                        padding: "15px 20px",
                        fontWeight: "bold",
                        fontSize: "16px",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                      }}
                    >
                      <span>
                        {rankCode} - {rankInfo.name}
                      </span>
                      <span
                        style={{
                          backgroundColor: "rgba(255,255,255,0.2)",
                          padding: "4px 12px",
                          borderRadius: "20px",
                          fontSize: "14px",
                        }}
                      >
                        {rankOfficers.length} officer
                        {rankOfficers.length !== 1 ? "s" : ""}
                      </span>
                    </div>

                    <div style={{ padding: "10px" }}>
                      {rankOfficers.map((officer) => {
                        const isSelected = selectedOfficers.includes(
                          officer.id
                        );
                        return (
                          <div
                            key={officer.docId}
                            onClick={() => handleOfficerSelection(officer.id)}
                            style={{
                              padding: "16px",
                              margin: "8px 0",
                              backgroundColor: isSelected ? "#d4edda" : "white",
                              border: isSelected
                                ? "3px solid #28a745"
                                : "2px solid #dee2e6",
                              borderRadius: "8px",
                              cursor: "pointer",
                              display: "flex",
                              justifyContent: "space-between",
                              alignItems: "center",
                              transition: "all 0.2s ease",
                            }}
                          >
                            <div style={{ flex: 1 }}>
                              <div
                                style={{
                                  fontWeight: "bold",
                                  fontSize: "16px",
                                  color: isSelected ? "#155724" : "#333",
                                  marginBottom: "4px",
                                }}
                              >
                                {officer.name}
                              </div>
                              <div
                                style={{
                                  fontSize: "14px",
                                  color: isSelected ? "#6c757d" : "#666",
                                  lineHeight: "1.4",
                                }}
                              >
                                ID: {officer.id} | {officer.department}
                                <br />
                                📞 {officer.phoneNumber}
                                {officer.isActive && (
                                  <span
                                    style={{
                                      marginLeft: "10px",
                                      backgroundColor: "#d4edda",
                                      color: "#155724",
                                      padding: "2px 8px",
                                      borderRadius: "12px",
                                      fontSize: "12px",
                                      fontWeight: "bold",
                                    }}
                                  >
                                    ACTIVE
                                  </span>
                                )}
                              </div>
                            </div>
                            <div
                              style={{
                                fontSize: "24px",
                                color: isSelected ? "#28a745" : "#dee2e6",
                                fontWeight: "bold",
                              }}
                            >
                              {isSelected ? "✅" : "⚪"}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {!officersLoading && !officersError && officers.length === 0 && (
            <div
              style={{
                padding: "40px",
                textAlign: "center",
                backgroundColor: "#fff3cd",
                borderRadius: "8px",
                border: "1px solid #ffeaa7",
              }}
            >
              <p style={{ color: "#856404", fontSize: "16px" }}>
                📝 No officers found. Please add officers to the system first.
              </p>
              <p style={{ color: "#856404", fontSize: "14px" }}>
                Go to Officer Roster to upload officer data.
              </p>
            </div>
          )}

          {selectedOfficers.length > 0 && (
            <div
              style={{
                marginTop: "15px",
                padding: "12px",
                backgroundColor: "#d4edda",
                borderRadius: "6px",
                border: "1px solid #c3e6cb",
              }}
            >
              <strong style={{ color: "#155724" }}>
                ✅ {selectedOfficers.length} officer(s) selected for deployment
              </strong>
            </div>
          )}

          <div style={{ marginTop: "20px", display: "flex", gap: "10px" }}>
            <button
              onClick={handlePreviousStep}
              style={{
                padding: "12px 24px",
                backgroundColor: "#6b7280",
                color: "white",
                border: "none",
                borderRadius: "6px",
                cursor: "pointer",
                fontSize: "14px",
                fontWeight: "bold",
              }}
            >
              ← Back to Map
            </button>
            <button
              onClick={handleNextStep}
              disabled={selectedOfficers.length === 0 || !deploymentName.trim()}
              style={{
                padding: "12px 24px",
                backgroundColor:
                  selectedOfficers.length > 0 && deploymentName.trim()
                    ? "#28a745"
                    : "#a0aec0",
                color: "white",
                border: "none",
                borderRadius: "6px",
                cursor:
                  selectedOfficers.length > 0 && deploymentName.trim()
                    ? "pointer"
                    : "not-allowed",
                fontSize: "14px",
                fontWeight: "bold",
              }}
            >
              Review Deployment →
            </button>
          </div>
        </div>
      )}

      {step === "confirm" && (
        <div>
          <h3>📋 Deployment Summary</h3>
          <div
            style={{
              backgroundColor: "#f8f9fa",
              padding: "20px",
              borderRadius: "8px",
              marginBottom: "20px",
              border: "1px solid #e9ecef",
            }}
          >
            <p>
              <strong>Deployment Name:</strong> {deploymentName}
            </p>
            <p>
              <strong>Duration:</strong> {deploymentDuration} hours
            </p>
            <p>
              <strong>Area Points:</strong> {path.length} polygon points
            </p>
            <p>
              <strong>Officers Selected:</strong> {selectedOfficers.length}
            </p>

            <div style={{ marginTop: "15px" }}>
              <strong>Selected Officers:</strong>
              <ul style={{ marginTop: "8px" }}>
                {selectedOfficers.map((officerId) => {
                  const officer = officers.find((o) => o.id === officerId);
                  return officer ? (
                    <li key={officerId} style={{ margin: "5px 0" }}>
                      {officer.name} ({officer.rank}) - {officer.phoneNumber}
                    </li>
                  ) : null;
                })}
              </ul>
            </div>
          </div>

          <div
            style={{
              backgroundColor: "#fff3cd",
              padding: "15px",
              borderRadius: "6px",
              marginBottom: "20px",
              border: "1px solid #ffeaa7",
            }}
          >
            <strong>⚠️ Deployment Process:</strong>
            <ol style={{ margin: "10px 0", paddingLeft: "20px" }}>
              <li>SMS notifications will be sent to all selected officers</li>
              <li>
                Each officer will receive a unique login link valid for{" "}
                {deploymentDuration} hours
              </li>
              <li>
                Officers can log in/out multiple times during the validity
                period
              </li>
              <li>
                After expiry, officers will only have basic dashboard access
              </li>
            </ol>
          </div>

          <div style={{ display: "flex", gap: "10px" }}>
            <button
              onClick={handlePreviousStep}
              style={{
                padding: "12px 24px",
                backgroundColor: "#6b7280",
                color: "white",
                border: "none",
                borderRadius: "6px",
                cursor: "pointer",
              }}
            >
              Back to Officers
            </button>
            <button
              onClick={handleDeployOfficers}
              disabled={loading}
              style={{
                padding: "12px 24px",
                backgroundColor: loading ? "#a0aec0" : "#dc2626",
                color: "white",
                border: "none",
                borderRadius: "6px",
                cursor: loading ? "not-allowed" : "pointer",
                fontWeight: "bold",
              }}
            >
              {loading ? "Deploying..." : "🚨 DEPLOY OFFICERS"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default DeploymentPlan;
