import React, { useState, useEffect } from "react";
import { GoogleMap, Polygon } from "@react-google-maps/api";
import {
  collection,
  query,
  where,
  getDocs,
  addDoc,
  doc,
  updateDoc,
  setDoc,
  onSnapshot,
} from "firebase/firestore";
import { db } from "../../firebaseConfig";

// Type definitions
interface Position {
  lat: number;
  lng: number;
}

interface GeofenceHistoryEntry {
  timestamp: string;
  status: "inside" | "outside";
  position: Position;
}

// A function to check if a point is inside a polygon with enhanced debugging
const isInsidePolygon = (
  point: google.maps.LatLngLiteral,
  polygonPath: google.maps.LatLngLiteral[]
) => {
  console.log("🔍 Polygon Check Debug:");
  console.log("Current Position:", point);
  console.log("Polygon Path:", polygonPath);
  console.log("Polygon Path Length:", polygonPath.length);

  if (polygonPath.length === 0) {
    console.log("❌ No polygon path defined");
    return false;
  }

  if (polygonPath.length < 3) {
    console.log("❌ Polygon needs at least 3 points");
    return false;
  }

  // Check if google.maps.geometry is available
  if (!window.google?.maps?.geometry?.poly) {
    console.error("❌ Google Maps Geometry library not loaded!");
    return false;
  }

  try {
    // Create polygon from the path
    const polygon = new google.maps.Polygon({ paths: polygonPath });
    const latLng = new google.maps.LatLng(point.lat, point.lng);

    // Use Google's containsLocation method
    const isInside = google.maps.geometry.poly.containsLocation(
      latLng,
      polygon
    );

    console.log("✅ Polygon check result:", isInside);
    console.log(
      "📍 Point:",
      `${point.lat.toFixed(6)}, ${point.lng.toFixed(6)}`
    );

    // Additional fallback using Ray Casting Algorithm
    if (!isInside) {
      const raycastResult = pointInPolygon(point, polygonPath);
      console.log("🎯 Raycast fallback result:", raycastResult);
      return raycastResult;
    }

    return isInside;
  } catch (error) {
    console.error("❌ Error in polygon check:", error);
    // Fallback to manual ray casting algorithm
    return pointInPolygon(point, polygonPath);
  }
};

// Fallback ray casting algorithm for polygon detection
const pointInPolygon = (
  point: google.maps.LatLngLiteral,
  polygon: google.maps.LatLngLiteral[]
) => {
  const x = point.lat;
  const y = point.lng;
  let inside = false;

  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].lat;
    const yi = polygon[i].lng;
    const xj = polygon[j].lat;
    const yj = polygon[j].lng;

    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }

  console.log("🎯 Ray casting result:", inside);
  return inside;
};

const OfficerView: React.FC = () => {
  const [currentPosition, setCurrentPosition] =
    useState<google.maps.LatLngLiteral | null>(null);
  const [isWithinArea, setIsWithinArea] = useState(false);
  const [status, setStatus] = useState("Off-Duty");
  const [deploymentArea, setDeploymentArea] = useState<
    google.maps.LatLngLiteral[]
  >([]);
  const [map, setMap] = useState<google.maps.Map | null>(null);
  const [marker, setMarker] =
    useState<google.maps.marker.AdvancedMarkerElement | null>(null);
  const [locationError, setLocationError] = useState<string>("");
  const [officerData, setOfficerData] = useState<any>(null);
  const [previouslyWithinArea, setPreviouslyWithinArea] = useState<
    boolean | null
  >(null);
  const [locationAccuracy, setLocationAccuracy] = useState<number | null>(null);
  const [gpsStatus, setGpsStatus] = useState<
    "searching" | "active" | "inactive"
  >("searching");
  const [geofenceHistory, setGeofenceHistory] = useState<
    GeofenceHistoryEntry[]
  >([]);
  const [lastGeofenceCheck, setLastGeofenceCheck] = useState<Date | null>(null);
  const [watchId, setWatchId] = useState<number | null>(null);

  // Enhanced GPS options for better accuracy
  const gpsOptions = {
    enableHighAccuracy: true,
    timeout: 15000, // Increased timeout
    maximumAge: 10000, // 10 seconds max age for cached position
  };

  // Stop existing location tracking
  const stopLocationTracking = () => {
    if (watchId) {
      navigator.geolocation.clearWatch(watchId);
      setWatchId(null);
      console.log("Geolocation watch stopped.");
    }
  };

  // Initialize continuous GPS tracking with better error handling
  const startLocationTracking = () => {
    // Stop any existing tracking before starting a new one
    stopLocationTracking();

    if (!navigator.geolocation) {
      setLocationError("Geolocation is not supported by this browser");
      setGpsStatus("inactive");
      return;
    }

    setGpsStatus("searching");
    setLocationError("Requesting location permission...");

    // First, try to get current position to trigger permission prompt
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const pos = {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        };

        setCurrentPosition(pos);
        setLocationAccuracy(position.coords.accuracy);
        setLocationError("");
        setGpsStatus("active");

        // Now start continuous watching
        const id = navigator.geolocation.watchPosition(
          (position) => {
            const pos = {
              lat: position.coords.latitude,
              lng: position.coords.longitude,
            };

            setCurrentPosition(pos);
            setLocationAccuracy(position.coords.accuracy);
            setLocationError("");
            setGpsStatus("active");

            // Update position in Firebase for real-time tracking
            if (officerData?.id) {
              updateOfficerPosition(pos, position.coords.accuracy);
            }

            // Check geofence status with new position
            if (deploymentArea.length > 0) {
              checkGeofenceWithPosition(pos);
            }
          },
          (error) => {
            console.error("GPS Watch Error:", error);
            handleLocationError(error);
          },
          gpsOptions
        );

        setWatchId(id);
      },
      (error) => {
        console.error("Initial GPS Error:", error);
        handleLocationError(error);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 } // Stricter options for first fix
    );
  };

  // Enhanced error handling function
  const handleLocationError = (error: GeolocationPositionError) => {
    setGpsStatus("inactive");

    switch (error.code) {
      case error.PERMISSION_DENIED:
        setLocationError(
          "❌ Location access denied. Please enable location permissions in your browser settings and refresh the page."
        );
        // Show instructions for enabling location
        setTimeout(() => {
          alert(`To enable location sharing:
1. Click the location icon (🔒) in your browser's address bar
2. Select "Allow" for location access
3. Refresh this page
4. If you don't see a prompt, check your browser settings`);
        }, 2000);
        break;
      case error.POSITION_UNAVAILABLE:
        setLocationError(
          "📡 Location information unavailable. Check your device's GPS and network connection."
        );
        break;
      case error.TIMEOUT:
        setLocationError("⏱️ Location request timed out. Retrying...");
        // Try to restart tracking after timeout
        setTimeout(startLocationTracking, 5000);
        break;
      default:
        setLocationError(
          "❓ An unknown GPS error occurred. Please try refreshing the page."
        );
    }
  };

  // Update officer position in Firebase
  const updateOfficerPosition = async (
    position: Position,
    accuracy: number
  ) => {
    if (!officerData) return;

    try {
      const positionUpdate = {
        position,
        accuracy,
        timestamp: new Date().toISOString(),
        lastSeen: new Date().toISOString(),
      };

      // Update in real-time positions collection
      await addDoc(collection(db, "officer_positions"), {
        officerId: officerData.id,
        ...positionUpdate,
      });

      // Update officer's current position
      const officerRef = doc(db, "officers", officerData.docId); // Use docId
      await updateDoc(officerRef, {
        currentPosition: positionUpdate,
      });
    } catch (error) {
      console.error("Error updating position:", error);
    }
  };

  // Enhanced geofence checking with history tracking
  const checkGeofenceWithPosition = (position: Position) => {
    const isInside = isInsidePolygon(position, deploymentArea);
    const now = new Date();

    setIsWithinArea(isInside);
    setLastGeofenceCheck(now);

    // Add to geofence history
    setGeofenceHistory((prev) => [
      ...prev.slice(-20), // Keep last 20 entries
      {
        timestamp: now.toISOString(),
        status: isInside ? "inside" : "outside",
        position,
      },
    ]);

    // Check if status changed and trigger alert if necessary
    const lastEntry = geofenceHistory[geofenceHistory.length - 1];
    if (lastEntry && lastEntry.status === "inside" && !isInside) {
      // Officer just left the geofence - trigger immediate alert
      triggerGeofenceExit(position);
    }
  };

  // Enhanced geofence exit alert with more details
  const triggerGeofenceExit = async (position: Position) => {
    if (!officerData) return;

    try {
      const alertData = {
        officerId: officerData.id,
        officerName: officerData.name,
        officerRank: officerData.rank,
        supervisorId: officerData.supervisorId || null,
        location: position,
        accuracy: locationAccuracy,
        timestamp: new Date().toISOString(),
        status: "active",
        alertType: "geofence_exit",
        department: officerData.department,
        deviceInfo: {
          userAgent: navigator.userAgent,
          platform: navigator.platform,
        },
      };

      // Create geofence alert
      await addDoc(collection(db, "geofence_alerts"), alertData);

      // Send SMS notifications
      await sendGeofenceAlerts();

      console.log("🚨 Geofence exit alert triggered");
    } catch (error) {
      console.error("Error triggering geofence alert:", error);
    }
  };

  // Enhanced SMS notification system
  const sendGeofenceAlerts = async () => {
    if (!officerData) return;

    const alertMessage = `🚨 ${officerData.name} left area
${window.location.origin}`;

    try {
      // Send to supervisor if available
      if (officerData.supervisorId) {
        const supervisorQuery = query(
          collection(db, "officers"),
          where("id", "==", officerData.supervisorId)
        );
        const supervisorSnapshot = await getDocs(supervisorQuery);

        if (!supervisorSnapshot.empty) {
          const supervisorData = supervisorSnapshot.docs[0].data();
          if (supervisorData.phoneNumber) {
            await fetch("/api/send-sms", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                to: supervisorData.phoneNumber,
                message: alertMessage,
              }),
            });
          }
        }
      }

      // Send to admin if configured
      const adminPhone = import.meta.env.VITE_ADMIN_PHONE_NUMBER;
      if (adminPhone) {
        await fetch("/api/send-sms", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            to: adminPhone,
            message: alertMessage,
          }),
        });
      }
    } catch (error) {
      console.error("Error sending geofence alerts:", error);
    }
  };

  // Get officer data from session
  useEffect(() => {
    const session = sessionStorage.getItem("officerSession");
    if (session) {
      const data = JSON.parse(session);
      setOfficerData(data);
      console.log("Officer logged in:", data);

      // Check if officer has deployment area data (either from deployment link or active deployment)
      if (data.deploymentArea && data.deploymentArea.length > 0) {
        setDeploymentArea(data.deploymentArea);
        console.log("Deployment area loaded:", data.deploymentArea);
        // Start location tracking immediately with the correct context
        startLocationTracking();
      } else {
        // No deployment area available
        console.log("No deployment area found for this officer.");
        setDeploymentArea([]); // Ensure no geofence is set
        startLocationTracking();
      }
    } else {
      // Redirect to login if no session
      window.location.href = "/officer-login";
    }
  }, []);

  // Real-time check for deployment validity
  useEffect(() => {
    if (!officerData?.deploymentId) return;

    const unsubscribe = onSnapshot(
      doc(db, "deployment_plans", officerData.deploymentId),
      (docSnapshot) => {
        if (!docSnapshot.exists()) {
          // Deployment has been deleted
          console.log("Deployment has been deleted, clearing deployment data");
          setDeploymentArea([]);

          // Update session to remove deployment data
          const updatedSession = {
            ...officerData,
            hasDeploymentAccess: false,
            deploymentArea: [],
            deploymentId: null,
            deploymentName: null,
            validUntil: null,
          };

          setOfficerData(updatedSession);
          sessionStorage.setItem(
            "officerSession",
            JSON.stringify(updatedSession)
          );

          alert(
            "Your deployment has been ended by the administrator. You now have basic dashboard access only."
          );
        } else {
          const deploymentData = docSnapshot.data();
          if (deploymentData.status !== "active") {
            // Deployment is no longer active
            console.log(
              "Deployment is no longer active, clearing deployment data"
            );
            setDeploymentArea([]);

            // Update session to remove deployment data
            const updatedSession = {
              ...officerData,
              hasDeploymentAccess: false,
              deploymentArea: [],
              deploymentId: null,
              deploymentName: null,
              validUntil: null,
            };

            setOfficerData(updatedSession);
            sessionStorage.setItem(
              "officerSession",
              JSON.stringify(updatedSession)
            );

            alert(
              "Your deployment has been completed. You now have basic dashboard access only."
            );
          }
        }
      },
      (error) => {
        console.error("Error listening to deployment changes:", error);
      }
    );

    return () => unsubscribe();
  }, [officerData?.deploymentId]);

  // Start GPS tracking when officer data is available
  useEffect(() => {
    if (officerData) {
      startLocationTracking();
    }

    // Cleanup function
    return () => {
      stopLocationTracking();
    };
  }, [officerData]);

  // Check deployment access validity
  const checkDeploymentAccess = () => {
    if (!officerData?.hasDeploymentAccess || !officerData.validUntil) {
      return { isValid: false, message: "No active deployment" };
    }

    const now = new Date();
    const validUntil = new Date(officerData.validUntil);

    if (now > validUntil) {
      return {
        isValid: false,
        message:
          "Deployment access expired. You now have basic dashboard access only.",
      };
    }

    const hoursLeft = Math.ceil(
      (validUntil.getTime() - now.getTime()) / (1000 * 60 * 60)
    );
    return {
      isValid: true,
      hoursLeft,
      validUntil: validUntil.toLocaleDateString("en-IN", {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }),
    };
  };

  const deploymentAccess = checkDeploymentAccess();

  // Monitor geofence status and trigger alerts
  const checkGeofenceStatus = async (currentlyWithinArea: boolean) => {
    if (!officerData || status === "Off-Duty") return;

    // Check if officer has left the area (was inside, now outside)
    if (
      previouslyWithinArea === true &&
      !currentlyWithinArea &&
      currentPosition
    ) {
      await triggerGeofenceAlert();
    }

    setPreviouslyWithinArea(currentlyWithinArea);
  };

  const triggerGeofenceAlert = async () => {
    if (!officerData || !currentPosition) return;

    try {
      // Get supervisor information
      let supervisorData = null;
      if (officerData.supervisorId) {
        const supervisorQuery = query(
          collection(db, "officers"),
          where("id", "==", officerData.supervisorId)
        );
        const supervisorSnapshot = await getDocs(supervisorQuery);
        if (!supervisorSnapshot.empty) {
          supervisorData = supervisorSnapshot.docs[0].data();
        }
      }

      // Create geofence alert
      await addDoc(collection(db, "geofence_alerts"), {
        officerId: officerData.id,
        officerName: officerData.name,
        officerRank: officerData.rank,
        supervisorId: officerData.supervisorId || null,
        supervisorName: supervisorData ? supervisorData.name : null,
        location: currentPosition,
        timestamp: new Date().toISOString(),
        status: "active",
        alertType: "geofence_exit",
        department: officerData.department,
      });

      // Send SMS to supervisor if available
      if (supervisorData && supervisorData.phoneNumber) {
        await fetch("/api/send-sms", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            to: supervisorData.phoneNumber,
            message: `🚨 ALERT: ${officerData.name} left area. Loc: ${currentPosition.lat.toFixed(4)}, ${currentPosition.lng.toFixed(4)}`,
          }),
        });
      }

      console.log("Geofence alert triggered for officer leaving area");
    } catch (error) {
      console.error("Error triggering geofence alert:", error);
    }
  };

  // Update the isWithinArea check to also monitor geofence status
  useEffect(() => {
    if (deploymentArea.length > 0 && currentPosition) {
      const isInside = isInsidePolygon(currentPosition, deploymentArea);
      setIsWithinArea(isInside);
      checkGeofenceStatus(isInside);
    }
  }, [currentPosition, deploymentArea, status]);

  useEffect(() => {
    if (!map || !currentPosition) return;

    // Clear existing marker
    if (marker) {
      marker.map = null;
    }

    // Create new marker using AdvancedMarkerElement
    const newMarker = new google.maps.marker.AdvancedMarkerElement({
      position: currentPosition,
      map: map,
      title: "Your Location",
    });

    setMarker(newMarker);
  }, [map, currentPosition]);

  const handleCheckIn = async () => {
    if (!officerData) {
      alert("Officer data not found. Please log in again.");
      return;
    }

    if (isWithinArea) {
      setStatus("On-Duty");
      try {
        await setDoc(doc(db, "officer_locations", officerData.id), {
          id: officerData.id,
          name: officerData.name,
          rank: officerData.rank,
          department: officerData.department,
          position: currentPosition,
          status: "On-Duty",
          lastUpdate: new Date(),
          hierarchyLevel: officerData.hierarchyLevel,
          supervisorId: officerData.supervisorId || null,
        });
        alert("Checked in successfully!");
        setPreviouslyWithinArea(true); // Set initial state for geofence monitoring
      } catch (error) {
        console.error("Error checking in: ", error);
        alert("Failed to check in.");
      }
    } else {
      alert("You must be within the designated area to check in.");
    }
  };

  const handleLogOffRequest = async () => {
    if (!officerData) return;

    try {
      await addDoc(collection(db, "log_off_requests"), {
        officerId: officerData.id,
        officerName: officerData.name,
        rank: officerData.rank,
        department: officerData.department,
        position: currentPosition,
        requestTime: new Date(),
        status: "pending",
        supervisorId: officerData.supervisorId || null,
      });
      alert("Log-off request submitted. Awaiting supervisor approval.");
    } catch (error) {
      console.error("Error submitting log-off request: ", error);
      alert("Failed to submit log-off request.");
    }
  };

  const handleLogout = () => {
    sessionStorage.removeItem("officerSession");
    window.location.href = "/officer-login";
  };

  const onMapLoad = (mapInstance: google.maps.Map) => {
    setMap(mapInstance);
  };

  // Show proper loading screen while waiting for location
  if (!currentPosition && gpsStatus === "searching") {
    return (
      <div
        style={{
          minHeight: "100vh",
          backgroundColor: "#f7fafc",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexDirection: "column",
        }}
      >
        <div
          style={{
            backgroundColor: "white",
            padding: "40px",
            borderRadius: "12px",
            boxShadow: "0 4px 12px rgba(0,0,0,0.1)",
            textAlign: "center",
            maxWidth: "400px",
          }}
        >
          <div
            style={{
              fontSize: "48px",
              marginBottom: "20px",
            }}
          >
            📍
          </div>
          <h2
            style={{
              color: "#1a365d",
              marginBottom: "15px",
            }}
          >
            Requesting Location Access
          </h2>
          <p
            style={{
              color: "#666",
              marginBottom: "20px",
              lineHeight: "1.5",
            }}
          >
            Please allow location access when prompted by your browser. This is
            required for duty check-in and tracking.
          </p>
          <div
            style={{
              display: "inline-block",
              width: "40px",
              height: "40px",
              border: "4px solid #f3f3f3",
              borderTop: "4px solid #3498db",
              borderRadius: "50%",
              animation: "spin 2s linear infinite",
            }}
          ></div>
          {locationError && (
            <div
              style={{
                marginTop: "20px",
                padding: "15px",
                backgroundColor: "#fff3cd",
                border: "1px solid #ffeaa7",
                borderRadius: "8px",
                color: "#856404",
              }}
            >
              {locationError}
            </div>
          )}
          <button
            onClick={startLocationTracking}
            style={{
              backgroundColor: "#3b82f6",
              color: "white",
              border: "none",
              padding: "12px 24px",
              borderRadius: "8px",
              cursor: "pointer",
              fontSize: "16px",
              fontWeight: "bold",
              display: "flex",
              alignItems: "center",
              gap: "8px",
              marginTop: "15px", // Added margin
            }}
          >
            🔄 Force Restart GPS
          </button>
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

  // Show error screen if location access failed
  if (!currentPosition && gpsStatus === "inactive") {
    return (
      <div
        style={{
          minHeight: "100vh",
          backgroundColor: "#f7fafc",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexDirection: "column",
        }}
      >
        <div
          style={{
            backgroundColor: "white",
            padding: "40px",
            borderRadius: "12px",
            boxShadow: "0 4px 12px rgba(0,0,0,0.1)",
            textAlign: "center",
            maxWidth: "500px",
          }}
        >
          <div
            style={{
              fontSize: "48px",
              marginBottom: "20px",
            }}
          >
            🚫
          </div>
          <h2
            style={{
              color: "#dc2626",
              marginBottom: "15px",
            }}
          >
            Location Access Required
          </h2>
          <div
            style={{
              backgroundColor: "#fee2e2",
              border: "1px solid #fecaca",
              borderRadius: "8px",
              padding: "15px",
              marginBottom: "20px",
              color: "#991b1b",
            }}
          >
            {locationError}
          </div>
          <div
            style={{
              backgroundColor: "#f0f9ff",
              border: "1px solid #bae6fd",
              borderRadius: "8px",
              padding: "15px",
              marginBottom: "20px",
              color: "#0c4a6e",
              textAlign: "left",
            }}
          >
            <h4 style={{ margin: "0 0 10px 0" }}>To enable location access:</h4>
            <ol style={{ margin: 0, paddingLeft: "20px" }}>
              <li>
                Look for the location icon (🔒) in your browser's address bar
              </li>
              <li>Click on it and select "Allow" for location access</li>
              <li>If no icon appears, go to your browser settings</li>
              <li>Find "Site Settings" or "Privacy and Security"</li>
              <li>Allow location access for this website</li>
              <li>Refresh this page</li>
            </ol>
          </div>
          <button
            onClick={() => window.location.reload()}
            style={{
              backgroundColor: "#3b82f6",
              color: "white",
              border: "none",
              padding: "12px 24px",
              borderRadius: "8px",
              cursor: "pointer",
              fontSize: "16px",
              fontWeight: "bold",
            }}
          >
            🔄 Retry Location Access
          </button>
          <button
            onClick={startLocationTracking}
            style={{
              backgroundColor: "#3b82f6",
              color: "white",
              border: "none",
              padding: "12px 24px",
              borderRadius: "8px",
              cursor: "pointer",
              fontSize: "16px",
              fontWeight: "bold",
              display: "flex",
              alignItems: "center",
              gap: "8px",
              marginTop: "15px", // Added margin
            }}
          >
            🔄 Force Restart GPS
          </button>
        </div>
      </div>
    );
  }

  if (!officerData) {
    return <div>Please log in to access officer dashboard.</div>;
  }

  if (!currentPosition) return <div>Acquiring location...</div>;

  return (
    <div style={{ minHeight: "100vh", backgroundColor: "#f7fafc" }}>
      {/* Header */}
      <div
        style={{
          backgroundColor: "#1a365d",
          color: "white",
          padding: "20px",
          boxShadow: "0 2px 4px rgba(0,0,0,0.1)",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <div>
            <h1 style={{ margin: 0, fontSize: "24px" }}>
              👮‍♂️ Officer Dashboard
            </h1>
            <p style={{ margin: "5px 0 0 0", opacity: 0.8, fontSize: "14px" }}>
              Welcome, {officerData.name} ({officerData.rank})
            </p>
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
            }}
          >
            🔓 Logout
          </button>
        </div>
      </div>

      <div style={{ padding: "30px" }}>
        {/* Enhanced GPS Status Display */}
        <div
          style={{
            backgroundColor:
              gpsStatus === "active"
                ? "#10b981"
                : gpsStatus === "searching"
                  ? "#f59e0b"
                  : "#ef4444",
            color: "white",
            padding: "15px",
            borderRadius: "8px",
            marginBottom: "20px",
          }}
        >
          <div style={{ fontWeight: "bold", marginBottom: "5px" }}>
            GPS Status:{" "}
            {gpsStatus === "active"
              ? "🟢 ACTIVE"
              : gpsStatus === "searching"
                ? "🟡 SEARCHING"
                : "🔴 INACTIVE"}
          </div>
          {currentPosition && (
            <div style={{ fontSize: "14px" }}>
              <div>
                Coordinates: {currentPosition.lat.toFixed(6)},{" "}
                {currentPosition.lng.toFixed(6)}
              </div>
              {locationAccuracy && (
                <div>Accuracy: ±{Math.round(locationAccuracy)} meters</div>
              )}
              {lastGeofenceCheck && (
                <div>Last Check: {lastGeofenceCheck.toLocaleTimeString()}</div>
              )}
            </div>
          )}
        </div>

        {/* Deployment Status Banner */}
        {officerData?.hasDeploymentAccess && (
          <div
            style={{
              backgroundColor: deploymentAccess.isValid ? "#e6fffa" : "#fff5f5",
              border: `2px solid ${
                deploymentAccess.isValid ? "#38b2ac" : "#f56565"
              }`,
              borderRadius: "10px",
              padding: "20px",
              marginBottom: "30px",
              boxShadow: "0 4px 12px rgba(0,0,0,0.1)",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <div>
                <h3
                  style={{
                    margin: "0 0 8px 0",
                    color: deploymentAccess.isValid ? "#2c7a7b" : "#c53030",
                    fontSize: "20px",
                    display: "flex",
                    alignItems: "center",
                    gap: "10px",
                  }}
                >
                  {deploymentAccess.isValid
                    ? "🚨 ACTIVE DEPLOYMENT"
                    : "⏰ DEPLOYMENT EXPIRED"}
                </h3>
                {deploymentAccess.isValid ? (
                  <div>
                    <p
                      style={{
                        margin: "5px 0",
                        color: "#2c7a7b",
                        fontWeight: "bold",
                      }}
                    >
                      {officerData.deploymentName}
                    </p>
                    <p
                      style={{
                        margin: "5px 0",
                        color: "#4a5568",
                        fontSize: "14px",
                      }}
                    >
                      Valid until: {deploymentAccess.validUntil} (
                      {deploymentAccess.hoursLeft}h remaining)
                    </p>
                  </div>
                ) : (
                  <p style={{ margin: "5px 0", color: "#c53030" }}>
                    {deploymentAccess.message}
                  </p>
                )}
              </div>
              <div
                style={{
                  padding: "10px 20px",
                  backgroundColor: deploymentAccess.isValid
                    ? "#38b2ac"
                    : "#f56565",
                  color: "white",
                  borderRadius: "20px",
                  fontSize: "14px",
                  fontWeight: "bold",
                }}
              >
                {deploymentAccess.isValid ? "ACTIVE" : "EXPIRED"}
              </div>
            </div>
          </div>
        )}

        {/* Basic Access Message for non-deployed officers */}
        {!officerData?.hasDeploymentAccess && (
          <div
            style={{
              backgroundColor: "#f7fafc",
              border: "2px solid #e2e8f0",
              borderRadius: "10px",
              padding: "20px",
              marginBottom: "30px",
              textAlign: "center",
            }}
          >
            <h3 style={{ margin: "0 0 10px 0", color: "#4a5568" }}>
              📱 Basic Dashboard Access
            </h3>
            <p style={{ margin: 0, color: "#718096", fontSize: "14px" }}>
              You have basic dashboard access. Full deployment features are
              available when you receive a deployment SMS.
            </p>
          </div>
        )}

        {/* Debug Panel - shows polygon check details */}
        <div
          style={{
            backgroundColor: "#f8f9fa",
            border: "2px solid #e9ecef",
            borderRadius: "10px",
            padding: "20px",
            marginBottom: "30px",
            fontSize: "14px",
            fontFamily: "monospace",
          }}
        >
          <h3 style={{ margin: "0 0 15px 0", color: "#495057" }}>
            🔍 Debug Information
          </h3>
          <div style={{ display: "grid", gap: "10px" }}>
            <div>
              <strong>Current Position:</strong>{" "}
              {currentPosition
                ? `${currentPosition.lat.toFixed(6)}, ${currentPosition.lng.toFixed(6)}`
                : "Not available"}
            </div>
            <div>
              <strong>Deployment Area Points:</strong> {deploymentArea.length}
            </div>
            <div>
              <strong>Has Deployment Access:</strong>{" "}
              {officerData?.hasDeploymentAccess ? "Yes" : "No"}
            </div>
            <div>
              <strong>Google Maps Geometry Loaded:</strong>{" "}
              {window.google?.maps?.geometry?.poly ? "✅ Yes" : "❌ No"}
            </div>
            <div>
              <strong>Polygon Check Result:</strong>
              <span
                style={{
                  color: isWithinArea ? "#28a745" : "#dc3545",
                  fontWeight: "bold",
                }}
              >
                {isWithinArea ? "✅ INSIDE" : "❌ OUTSIDE"}
              </span>
            </div>
            {deploymentArea.length > 0 && (
              <details style={{ marginTop: "10px" }}>
                <summary style={{ cursor: "pointer", fontWeight: "bold" }}>
                  Show Polygon Coordinates ({deploymentArea.length} points)
                </summary>
                <div
                  style={{
                    marginTop: "10px",
                    maxHeight: "200px",
                    overflow: "auto",
                    background: "#fff",
                    padding: "10px",
                    borderRadius: "5px",
                  }}
                >
                  {deploymentArea.map((point, index) => (
                    <div key={index}>
                      Point {index + 1}: {point.lat.toFixed(6)},{" "}
                      {point.lng.toFixed(6)}
                    </div>
                  ))}
                </div>
              </details>
            )}
          </div>
        </div>

        {/* Status Cards */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(250px, 1fr))",
            gap: "20px",
            marginBottom: "30px",
          }}
        >
          <div
            style={{
              backgroundColor: "white",
              padding: "20px",
              borderRadius: "10px",
              border: "2px solid #e2e8f0",
              boxShadow: "0 2px 4px rgba(0,0,0,0.1)",
            }}
          >
            <h3 style={{ margin: "0 0 10px 0", color: "#1a365d" }}>Status</h3>
            <div
              style={{
                fontSize: "20px",
                fontWeight: "bold",
                color: status === "On-Duty" ? "#10b981" : "#ef4444",
                padding: "8px 16px",
                backgroundColor: status === "On-Duty" ? "#d1fae5" : "#fee2e2",
                borderRadius: "20px",
                textAlign: "center",
              }}
            >
              {status}
            </div>
          </div>

          <div
            style={{
              backgroundColor: "white",
              padding: "20px",
              borderRadius: "10px",
              border: "2px solid #e2e8f0",
              boxShadow: "0 2px 4px rgba(0,0,0,0.1)",
            }}
          >
            <h3 style={{ margin: "0 0 10px 0", color: "#1a365d" }}>Position</h3>
            <div style={{ fontSize: "14px", color: "#666" }}>
              {currentPosition?.lat.toFixed(6)},{" "}
              {currentPosition?.lng.toFixed(6)}
            </div>
          </div>

          <div
            style={{
              backgroundColor: "white",
              padding: "20px",
              borderRadius: "10px",
              border: "2px solid #e2e8f0",
              boxShadow: "0 2px 4px rgba(0,0,0,0.1)",
            }}
          >
            <h3 style={{ margin: "0 0 10px 0", color: "#1a365d" }}>
              {officerData?.hasDeploymentAccess
                ? "Deployment Area"
                : "Assignment Area"}
            </h3>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "10px",
                fontSize: "16px",
                fontWeight: "bold",
              }}
            >
              <span style={{ color: isWithinArea ? "#10b981" : "#ef4444" }}>
                {isWithinArea ? "✓" : "✗"}
              </span>
              {isWithinArea ? "Within Area" : "Outside Area"}
            </div>
          </div>
        </div>

        {/* Show limited functionality message for expired deployments */}
        {officerData?.hasDeploymentAccess && !deploymentAccess.isValid && (
          <div
            style={{
              backgroundColor: "#fff3cd",
              border: "1px solid #ffeaa7",
              padding: "15px",
              margin: "0 0 20px 0",
              borderRadius: "8px",
            }}
          >
            <p style={{ color: "#856404", margin: 0, fontWeight: "bold" }}>
              ⚠️ Your deployment access has expired. You can view your location
              but cannot check in or perform duty actions.
            </p>
          </div>
        )}

        {locationError && (
          <div
            style={{
              backgroundColor: "#fff3cd",
              border: "1px solid #ffeaa7",
              padding: "15px",
              margin: "0 0 20px 0",
              borderRadius: "8px",
            }}
          >
            <p style={{ color: "#856404", margin: 0, fontWeight: "bold" }}>
              ⚠️ {locationError}
            </p>
          </div>
        )}

        {/* Action Buttons - Modified based on deployment access */}
        <div
          style={{
            display: "flex",
            gap: "15px",
            marginBottom: "30px",
            flexWrap: "wrap",
          }}
        >
          <button
            onClick={handleCheckIn}
            disabled={
              !isWithinArea ||
              status === "On-Duty" ||
              (officerData?.hasDeploymentAccess && !deploymentAccess.isValid) ||
              gpsStatus !== "active"
            }
            style={{
              fontSize: "18px",
              padding: "15px 30px",
              backgroundColor:
                !isWithinArea ||
                status === "On-Duty" ||
                (officerData?.hasDeploymentAccess &&
                  !deploymentAccess.isValid) ||
                gpsStatus !== "active"
                  ? "#a0aec0"
                  : "#10b981",
              color: "white",
              border: "none",
              borderRadius: "8px",
              cursor:
                !isWithinArea ||
                status === "On-Duty" ||
                (officerData?.hasDeploymentAccess &&
                  !deploymentAccess.isValid) ||
                gpsStatus !== "active"
                  ? "not-allowed"
                  : "pointer",
              fontWeight: "bold",
              boxShadow: "0 4px 12px rgba(16, 185, 129, 0.3)",
            }}
          >
            📍 Check-In
            {officerData?.hasDeploymentAccess &&
              !deploymentAccess.isValid &&
              " (Expired)"}
            {gpsStatus !== "active" && " (No GPS)"}
          </button>
          <button
            onClick={handleLogOffRequest}
            disabled={
              status !== "On-Duty" ||
              (officerData?.hasDeploymentAccess && !deploymentAccess.isValid)
            }
            style={{
              fontSize: "18px",
              padding: "15px 30px",
              backgroundColor:
                status !== "On-Duty" ||
                (officerData?.hasDeploymentAccess && !deploymentAccess.isValid)
                  ? "#a0aec0"
                  : "#f59e0b",
              color: "white",
              border: "none",
              borderRadius: "8px",
              cursor:
                status !== "On-Duty" ||
                (officerData?.hasDeploymentAccess && !deploymentAccess.isValid)
                  ? "not-allowed"
                  : "pointer",
              fontWeight: "bold",
              boxShadow: "0 4px 12px rgba(245, 158, 11, 0.3)",
            }}
          >
            🏃‍♂️ Request Log-Off
            {officerData?.hasDeploymentAccess &&
              !deploymentAccess.isValid &&
              " (Expired)"}
          </button>
        </div>

        {/* Map */}
        <div
          style={{
            height: "400px",
            width: "100%",
            borderRadius: "10px",
            overflow: "hidden",
            boxShadow: "0 4px 12px rgba(0,0,0,0.1)",
          }}
        >
          <GoogleMap
            mapContainerStyle={{ height: "100%", width: "100%" }}
            center={currentPosition || center}
            zoom={15}
            onLoad={onMapLoad}
            options={{
              mapId: "goa-police-map", // Required for Advanced Markers
            }}
          >
            {/* Marker is now handled in useEffect */}
            {deploymentArea.length > 0 && (
              <Polygon
                paths={deploymentArea}
                options={{
                  fillColor: isWithinArea ? "#10b981" : "#ef4444",
                  fillOpacity: 0.2,
                  strokeColor: isWithinArea ? "#059669" : "#dc2626",
                  strokeWeight: 3,
                }}
              />
            )}
          </GoogleMap>
        </div>
      </div>
    </div>
  );
};

const center = {
  lat: 15.4989,
  lng: 73.8278,
};

export default OfficerView;
