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

// A function to check if a point is inside a polygon
const isInsidePolygon = (
  point: google.maps.LatLngLiteral,
  polygonPath: google.maps.LatLngLiteral[]
) => {
  if (polygonPath.length < 3) return false;
  if (!window.google?.maps?.geometry?.poly) return false;

  try {
    const polygon = new google.maps.Polygon({ paths: polygonPath });
    const latLng = new google.maps.LatLng(point.lat, point.lng);
    return google.maps.geometry.poly.containsLocation(latLng, polygon);
  } catch (error) {
    console.error("Error in polygon check:", error);
    return false;
  }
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
  const [locationAccuracy, setLocationAccuracy] = useState<number | null>(null);
  const [gpsStatus, setGpsStatus] = useState<
    "searching" | "active" | "inactive"
  >("searching");
  const [lastGeofenceCheck, setLastGeofenceCheck] = useState<Date | null>(null);
  const [watchId, setWatchId] = useState<number | null>(null);

  const gpsOptions = {
    enableHighAccuracy: true,
    timeout: 15000,
    maximumAge: 10000,
  };

  const stopLocationTracking = () => {
    if (watchId) {
      navigator.geolocation.clearWatch(watchId);
      setWatchId(null);
    }
  };

  const startLocationTracking = () => {
    stopLocationTracking();
    if (!navigator.geolocation) {
      setLocationError("Geolocation is not supported by this browser");
      setGpsStatus("inactive");
      return;
    }

    setGpsStatus("searching");
    setLocationError("Requesting location permission...");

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

            if (officerData?.id) {
              updateOfficerPosition(pos, position.coords.accuracy);
            }
            if (deploymentArea.length > 0) {
              checkGeofenceWithPosition(pos);
            }
          },
          (error) => handleLocationError(error),
          gpsOptions
        );
        setWatchId(id);
      },
      (error) => handleLocationError(error),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  const handleLocationError = (error: GeolocationPositionError) => {
    setGpsStatus("inactive");
    switch (error.code) {
      case error.PERMISSION_DENIED:
        setLocationError(
          "Location access denied. Please enable it in your browser settings."
        );
        break;
      case error.POSITION_UNAVAILABLE:
        setLocationError("Location information is unavailable.");
        break;
      case error.TIMEOUT:
        setLocationError("Location request timed out. Retrying...");
        setTimeout(startLocationTracking, 5000);
        break;
      default:
        setLocationError("An unknown GPS error occurred.");
    }
  };

  const updateOfficerPosition = async (
    position: Position,
    accuracy: number
  ) => {
    if (!officerData) return;
    try {
      const officerRef = doc(db, "officers", officerData.docId);
      await updateDoc(officerRef, {
        currentPosition: { position, accuracy, timestamp: new Date().toISOString() },
      });
    } catch (error) {
      console.error("Error updating position:", error);
    }
  };

  const checkGeofenceWithPosition = (position: Position) => {
    const isInside = isInsidePolygon(position, deploymentArea);
    setLastGeofenceCheck(new Date());

    if (isWithinArea && !isInside) {
      triggerGeofenceExit(position);
    }
    setIsWithinArea(isInside);
  };

  const triggerGeofenceExit = async (position: Position) => {
    if (!officerData) return;
    try {
      const alertData = {
        officerId: officerData.id,
        officerName: officerData.name,
        officerRank: officerData.rank,
        location: position,
        accuracy: locationAccuracy,
        timestamp: new Date().toISOString(),
        status: "active",
        alertType: "geofence_exit",
        deploymentId: officerData.deploymentId,
      };
      await addDoc(collection(db, "geofence_alerts"), alertData);
      await sendInAppNotifications(officerData);
    } catch (error) {
      console.error("Error triggering geofence alert:", error);
    }
  };

  const sendInAppNotifications = async (exitingOfficer: any) => {
    if (!exitingOfficer?.deploymentId) return;

    const q = query(
      collection(db, "officer_deployments"),
      where("deploymentId", "==", exitingOfficer.deploymentId)
    );
    const querySnapshot = await getDocs(q);

    let highestRank = -1;
    let seniorOfficerId: string | null = null;

    const deployedOfficers = querySnapshot.docs.map((doc) => doc.data());

    for (const officer of deployedOfficers) {
      if (officer.hierarchyLevel > highestRank) {
        highestRank = officer.hierarchyLevel;
        seniorOfficerId = officer.officerId;
      }
    }

    if (seniorOfficerId && seniorOfficerId !== exitingOfficer.id) {
      const notification = {
        recipientId: seniorOfficerId,
        title: "Geofence Alert",
        message: `${exitingOfficer.rank} ${exitingOfficer.name} has left their designated zone.`,
        timestamp: new Date().toISOString(),
        status: "unread",
      };
      await addDoc(collection(db, "notifications"), notification);
    }
  };

  useEffect(() => {
    const session = sessionStorage.getItem("officerSession");
    if (session) {
      const data = JSON.parse(session);
      setOfficerData(data);
      if (data.deploymentArea && data.deploymentArea.length > 0) {
        setDeploymentArea(data.deploymentArea);
      }
      startLocationTracking();
    } else {
      window.location.href = "/officer-login";
    }
    return () => stopLocationTracking();
  }, []);

  useEffect(() => {
    if (!officerData?.deploymentId) return;
    const unsub = onSnapshot(doc(db, "deployment_plans", officerData.deploymentId), (doc) => {
      if (!doc.exists() || doc.data().status !== 'active') {
        setDeploymentArea([]);
        const updatedSession = { ...officerData, deploymentArea: [], deploymentId: null };
        setOfficerData(updatedSession);
        sessionStorage.setItem("officerSession", JSON.stringify(updatedSession));
        alert("Your deployment is no longer active.");
      }
    });
    return () => unsub();
  }, [officerData?.deploymentId]);

  useEffect(() => {
    if (deploymentArea.length > 0 && currentPosition) {
      const isInside = isInsidePolygon(currentPosition, deploymentArea);
      setIsWithinArea(isInside);
    }
  }, [currentPosition, deploymentArea]);

  useEffect(() => {
    if (map && currentPosition) {
      if (marker) marker.map = null;
      const newMarker = new google.maps.marker.AdvancedMarkerElement({ position: currentPosition, map, title: "Your Location" });
      setMarker(newMarker);
    }
  }, [map, currentPosition]);

  const handleCheckIn = async () => {
    if (!officerData) return;
    if (isWithinArea) {
      setStatus("On-Duty");
      try {
        await setDoc(doc(db, "officer_locations", officerData.id), {
          ...officerData,
          position: currentPosition,
          status: "On-Duty",
          lastUpdate: new Date(),
        });
        alert("Checked in successfully!");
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
        requestTime: new Date(),
        status: "pending",
      });
      alert("Log-off request submitted.");
    } catch (error) {
      alert("Failed to submit log-off request.");
    }
  };

  const handleLogout = () => {
    sessionStorage.removeItem("officerSession");
    window.location.href = "/officer-login";
  };

  const onMapLoad = (mapInstance: google.maps.Map) => setMap(mapInstance);

  if (!officerData || !currentPosition) {
    return <div style={styles.loadingContainer}>{locationError || "Acquiring location..."}</div>;
  }

  return (
    <div style={styles.container}>
      <header style={styles.header}>
        <div>
          <h1 style={styles.headerTitle}>Officer Dashboard</h1>
          <p style={styles.headerSubtitle}>Welcome, {officerData.name} ({officerData.rank})</p>
        </div>
        <button onClick={handleLogout} style={styles.logoutButton}>Logout</button>
      </header>

      <main style={styles.mainContent}>
        <div style={styles.statusGrid}>
          <div style={styles.statusCard}>
            <h3 style={styles.cardTitle}>Status</h3>
            <p style={{...styles.statusText, color: status === 'On-Duty' ? '#10b981' : '#ef4444'}}>{status}</p>
          </div>
          <div style={styles.statusCard}>
            <h3 style={styles.cardTitle}>Position</h3>
            <p style={styles.cardText}>{currentPosition.lat.toFixed(4)}, {currentPosition.lng.toFixed(4)}</p>
          </div>
          <div style={styles.statusCard}>
            <h3 style={styles.cardTitle}>Deployment Area</h3>
            <p style={{...styles.cardText, color: isWithinArea ? '#10b981' : '#ef4444'}}>{isWithinArea ? "Within Area" : "Outside Area"}</p>
          </div>
        </div>

        <div style={styles.actionContainer}>
          <button onClick={handleCheckIn} disabled={!isWithinArea || status === "On-Duty"} style={styles.primaryButton}>Check-In</button>
          <button onClick={handleLogOffRequest} disabled={status !== "On-Duty"} style={styles.secondaryButton}>Request Log-Off</button>
        </div>

        <div style={styles.mapContainer}>
          <GoogleMap
            mapContainerStyle={{ height: "100%", width: "100%" }}
            center={currentPosition}
            zoom={15}
            onLoad={onMapLoad}
            options={{ mapId: "goa-police-map" }}
          >
            {deploymentArea.length > 0 && (
              <Polygon
                paths={deploymentArea}
                options={{
                  fillColor: isWithinArea ? "#10b981" : "#ef4444",
                  fillOpacity: 0.2,
                  strokeColor: isWithinArea ? "#059669" : "#dc2626",
                  strokeWeight: 2,
                }}
              />
            )}
          </GoogleMap>
        </div>
      </main>
    </div>
  );
};

const styles = {
  container: { minHeight: '100vh', backgroundColor: '#f8f9fa', color: '#343a40' },
  loadingContainer: { display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh', fontSize: '18px' },
  header: { backgroundColor: '#1a365d', color: 'white', padding: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' },
  headerTitle: { margin: 0, fontSize: '24px', fontWeight: 'bold' },
  headerSubtitle: { margin: '5px 0 0 0', fontSize: '14px', opacity: 0.9 },
  logoutButton: { backgroundColor: '#dc3545', color: 'white', border: 'none', padding: '10px 15px', borderRadius: '5px', cursor: 'pointer', fontSize: '14px', fontWeight: 'bold' },
  mainContent: { padding: '20px' },
  statusGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '20px', marginBottom: '20px' },
  statusCard: { backgroundColor: 'white', padding: '20px', borderRadius: '8px', boxShadow: '0 2px 4px rgba(0,0,0,0.1)' },
  cardTitle: { margin: '0 0 10px 0', fontSize: '16px', color: '#495057' },
  cardText: { fontSize: '18px', fontWeight: 'bold', margin: 0 },
  statusText: { fontSize: '18px', fontWeight: 'bold', margin: 0 },
  actionContainer: { display: 'flex', gap: '15px', marginBottom: '20px' },
  primaryButton: { backgroundColor: '#28a745', color: 'white', border: 'none', padding: '15px 25px', borderRadius: '5px', cursor: 'pointer', fontSize: '16px', fontWeight: 'bold' },
  secondaryButton: { backgroundColor: '#ffc107', color: '#212529', border: 'none', padding: '15px 25px', borderRadius: '5px', cursor: 'pointer', fontSize: '16px', fontWeight: 'bold' },
  mapContainer: { height: '500px', width: '100%', borderRadius: '8px', overflow: 'hidden', boxShadow: '0 2px 4px rgba(0,0,0,0.1)' },
};

export default OfficerView;
