import React, { useState, useEffect, useRef } from "react";
import { GoogleMap, Polygon } from "@react-google-maps/api";
import { db } from "../../firebaseConfig";
import {
  collection,
  onSnapshot,
  QueryDocumentSnapshot,
  doc,
  deleteDoc,
  query,
  where,
  getDocs,
} from "firebase/firestore";

const containerStyle = {
  width: "100%",
  height: "500px",
};

const center = {
  lat: 15.4989,
  lng: 73.8278,
};

interface OfficerLocation {
  id: string;
  name: string;
  rank: string;
  department: string;
  position: google.maps.LatLngLiteral;
  status: string;
  lastUpdate: Date;
  hierarchyLevel: number;
}

interface DeploymentArea {
  id: string;
  name: string;
  area: google.maps.LatLngLiteral[];
  status: string;
  createdAt: Date;
}

const RealtimeMonitor: React.FC = () => {
  const [officerLocations, setOfficerLocations] = useState<OfficerLocation[]>(
    []
  );
  const [deploymentAreas, setDeploymentAreas] = useState<DeploymentArea[]>([]);
  const [map, setMap] = useState<google.maps.Map | null>(null);
  const [markers, setMarkers] = useState<
    google.maps.marker.AdvancedMarkerElement[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [lastUpdate, setLastUpdate] = useState<Date>(new Date());
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [isGoogleMapsReady, setIsGoogleMapsReady] = useState(false);

  useEffect(() => {
    const checkGoogleMaps = () => {
      if (
        window.google?.maps?.places?.Autocomplete &&
        window.google?.maps?.geometry
      ) {
        setIsGoogleMapsReady(true);
      } else {
        setTimeout(checkGoogleMaps, 100);
      }
    };
    checkGoogleMaps();
  }, []);

  useEffect(() => {
    const unsubscribe = onSnapshot(
      collection(db, "officer_locations"),
      (snapshot) => {
        const locations: OfficerLocation[] = [];
        snapshot.forEach((doc: QueryDocumentSnapshot) => {
          const data = doc.data();
          if (data.position && data.status === "On-Duty") {
            locations.push({
              id: doc.id,
              name: data.name || "Unknown Officer",
              rank: data.rank || "Officer",
              department: data.department || "Unknown",
              position: data.position,
              status: data.status,
              lastUpdate: data.lastUpdate?.toDate() || new Date(),
              hierarchyLevel: data.hierarchyLevel || 1,
            });
          }
        });
        setOfficerLocations(locations);
        setLastUpdate(new Date());
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, []);

  useEffect(() => {
    const unsubscribe = onSnapshot(
      collection(db, "deployment_plans"),
      (snapshot) => {
        const areas: DeploymentArea[] = [];
        snapshot.forEach((doc: QueryDocumentSnapshot) => {
          const data = doc.data();
          if (
            data.status === "active" &&
            data.area &&
            Array.isArray(data.area)
          ) {
            areas.push({
              id: doc.id,
              name: data.name || "Deployment Area",
              area: data.area,
              status: data.status,
              createdAt: data.createdAt?.toDate() || new Date(),
            });
          }
        });
        areas.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
        setDeploymentAreas(areas);
      }
    );

    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!map) return;

    markers.forEach((marker) => {
      marker.map = null;
    });

    const newMarkers = officerLocations.map((officer) => {
      const markerDiv = document.createElement("div");
      markerDiv.innerHTML = `
        <div style="
          background: ${getOfficerColor(officer.hierarchyLevel)};
          border: 3px solid white;
          border-radius: 50%;
          width: 40px;
          height: 40px;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 16px;
          font-weight: bold;
          color: white;
          box-shadow: 0 4px 8px rgba(0,0,0,0.3);
          cursor: pointer;
        ">
          ${officer.rank.charAt(0).toUpperCase()}
        </div>
      `;

      const marker = new google.maps.marker.AdvancedMarkerElement({
        position: officer.position,
        map: map,
        title: `${officer.name} (${officer.rank})`,
        content: markerDiv,
      });

      markerDiv.addEventListener("click", () => {
        const infoWindow = new google.maps.InfoWindow({
          content: `
            <div style="padding: 10px; min-width: 200px;">
              <h3 style="margin: 0 0 8px 0; color: #1a365d;">${officer.name}</h3>
              <p style="margin: 2px 0;"><strong>Rank:</strong> ${officer.rank}</p>
              <p style="margin: 2px 0;"><strong>Department:</strong> ${officer.department}</p>
              <p style="margin: 2px 0;"><strong>Status:</strong> 
                <span style="color: #10b981; font-weight: bold;">${officer.status}</span>
              </p>
              <p style="margin: 2px 0;"><strong>Last Update:</strong> 
                ${officer.lastUpdate.toLocaleTimeString()}
              </p>
              <p style="margin: 2px 0; font-size: 12px; color: #666;">
                ${officer.position.lat.toFixed(6)}, ${officer.position.lng.toFixed(6)}
              </p>
            </div>
          `,
        });
        infoWindow.open(map, marker);
      });

      return marker;
    });

    setMarkers(newMarkers);
  }, [map, officerLocations]);

  useEffect(() => {
    if (isGoogleMapsReady && searchInputRef.current && map) {
      const autocomplete = new google.maps.places.Autocomplete(
        searchInputRef.current,
        {
          fields: ["geometry.location", "name"],
          types: ["geocode"],
        }
      );

      autocomplete.bindTo("bounds", map);

      autocomplete.addListener("place_changed", () => {
        const place = autocomplete.getPlace();
        if (place.geometry && place.geometry.location && map) {
          map.panTo(place.geometry.location);
          map.setZoom(15);
        }
      });

      return () => {
        if (window.google) {
          google.maps.event.clearInstanceListeners(autocomplete);
        }
      };
    }
  }, [isGoogleMapsReady, map]);

  const getOfficerColor = (hierarchyLevel: number) => {
    switch (hierarchyLevel) {
      case 5: return "#dc2626";
      case 4: return "#ea580c";
      case 3: return "#ca8a04";
      case 2: return "#16a34a";
      case 1: default: return "#2563eb";
    }
  };

  const onMapLoad = (mapInstance: google.maps.Map) => {
    setMap(mapInstance);
  };

  const handleDeleteDeployment = async (
    deploymentId: string,
    deploymentName: string
  ) => {
    if (window.confirm(`Are you sure you want to delete the deployment area "${deploymentName}"?`)) {
      try {
        await deleteDoc(doc(db, "deployment_plans", deploymentId));
        const officerDeploymentsQuery = query(
          collection(db, "officer_deployments"),
          where("deploymentId", "==", deploymentId)
        );
        const officerDeploymentsSnapshot = await getDocs(officerDeploymentsQuery);
        const deletePromises = officerDeploymentsSnapshot.docs.map((doc) => deleteDoc(doc.ref));
        if (deletePromises.length > 0) {
          await Promise.all(deletePromises);
        }
        alert(`Deployment area "${deploymentName}" has been deleted.`);
      } catch (error) {
        console.error("Error deleting deployment:", error);
        alert("Failed to delete deployment area.");
      }
    }
  };

  if (!isGoogleMapsReady) {
    return (
      <div style={{ padding: "20px", textAlign: "center" }}>
        <h2 style={{ color: "#1a365d" }}>Loading Real-time Monitor...</h2>
      </div>
    );
  }

  return (
    <div style={{ padding: "20px" }}>
      <div style={{ marginBottom: "20px" }}>
        <h2 style={{ margin: "0 0 10px 0" }}>Real-time Monitor</h2>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "15px", backgroundColor: "#f8f9fa", borderRadius: "8px", border: "1px solid #e9ecef" }}>
          <div>
            <span style={{ fontSize: "16px", fontWeight: "bold", color: "#1a365d" }}>Active Officers: {officerLocations.length}</span>
            <span style={{ marginLeft: "20px", fontSize: "16px", fontWeight: "bold", color: "#1a365d" }}>Deployment Areas: {deploymentAreas.length}</span>
          </div>
          <div style={{ fontSize: "14px", color: "#666" }}>
            Last updated: {lastUpdate.toLocaleTimeString()}
            {loading && <span style={{ color: "#f59e0b", marginLeft: "10px" }}>Loading...</span>}
          </div>
        </div>
      </div>

      <div style={{ marginBottom: "15px" }}>
        <input
          ref={searchInputRef}
          type="text"
          placeholder="Search for a location"
          style={{ boxSizing: `border-box`, border: `1px solid #ccc`, width: `100%`, height: `40px`, padding: `0 12px`, borderRadius: `8px`, fontSize: `16px` }}
          disabled={!isGoogleMapsReady}
        />
      </div>

      <div style={{ marginBottom: "15px", padding: "12px", backgroundColor: "#ffffff", borderRadius: "8px", border: "1px solid #e2e8f0" }}>
        <strong style={{ marginRight: "15px" }}>Legend:</strong>
        <span style={{ marginRight: "15px", display: 'inline-flex', alignItems: 'center' }}><span style={{ display: 'inline-block', width: '12px', height: '12px', borderRadius: '50%', backgroundColor: "#dc2626", marginRight: '8px' }}></span>Senior Officers</span>
        <span style={{ marginRight: "15px", display: 'inline-flex', alignItems: 'center' }}><span style={{ display: 'inline-block', width: '12px', height: '12px', borderRadius: '50%', backgroundColor: "#2563eb", marginRight: '8px' }}></span>Junior Officers</span>
        <span style={{ marginRight: "15px", display: 'inline-flex', alignItems: 'center' }}><span style={{ display: 'inline-block', width: '12px', height: '12px', borderRadius: '50%', backgroundColor: "#10b981", marginRight: '8px' }}></span>Deployment Areas</span>
      </div>

      <div style={{ borderRadius: "12px", overflow: "hidden", boxShadow: "0 4px 12px rgba(0,0,0,0.15)" }}>
        <GoogleMap
          mapContainerStyle={containerStyle}
          center={center}
          zoom={12}
          onLoad={onMapLoad}
          options={{ mapId: "goa-police-map" }}
        >
          {deploymentAreas.map((area) => (
            <Polygon
              key={area.id}
              paths={area.area}
              options={{ fillColor: "#10b981", fillOpacity: 0.15, strokeColor: "#059669", strokeWeight: 3, strokeOpacity: 0.8, clickable: true }}
              onClick={() => {
                const infoWindow = new google.maps.InfoWindow({ content: `<div style="padding: 10px;"><h3 style="margin: 0 0 8px 0; color: #059669;">${area.name}</h3><p style="margin: 2px 0;"><strong>Status:</strong> ${area.status}</p><p style="margin: 2px 0;"><strong>Created:</strong> ${area.createdAt.toLocaleDateString()}</p></div>`, position: area.area[0] });
                if (map) infoWindow.open(map);
              }}
            />
          ))}
        </GoogleMap>
      </div>

      {deploymentAreas.length > 0 && (
        <div style={{ marginTop: "20px" }}>
          <h3>Active Deployment Areas</h3>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(350px, 1fr))", gap: "15px" }}>
            {deploymentAreas.map((area) => (
              <div key={area.id} style={{ padding: "15px", backgroundColor: "white", borderRadius: "8px", border: "2px solid #10b981" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "10px" }}>
                  <div style={{ flex: 1 }}>
                    <h4 style={{ margin: "0 0 5px 0", color: "#059669" }}>{area.name}</h4>
                    <p style={{ margin: "2px 0", fontSize: "14px", color: "#666" }}>Status: <span style={{ color: "#10b981", fontWeight: "bold" }}>{area.status}</span></p>
                    <p style={{ margin: "2px 0", fontSize: "12px", color: "#666" }}>Created: {area.createdAt.toLocaleDateString()} at {area.createdAt.toLocaleTimeString()}</p>
                  </div>
                  <button onClick={() => handleDeleteDeployment(area.id, area.name)} style={{ padding: "8px 12px", backgroundColor: "#dc2626", color: "white", border: "none", borderRadius: "6px", cursor: "pointer", fontSize: "12px", fontWeight: "bold", marginLeft: "10px" }}>Delete</button>
                </div>
                <button onClick={() => { if (map && area.area.length > 0) { const bounds = new google.maps.LatLngBounds(); area.area.forEach((point) => bounds.extend(point)); map.fitBounds(bounds); } }} style={{ padding: "6px 12px", backgroundColor: "#3b82f6", color: "white", border: "none", borderRadius: "4px", cursor: "pointer", fontSize: "12px", width: "100%" }}>View on Map</button>
              </div>
            ))}
          </div>
        </div>
      )}

      {officerLocations.length > 0 && (
        <div style={{ marginTop: "20px" }}>
          <h3>Active Officers</h3>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: "15px" }}>
            {officerLocations.map((officer) => (
              <div key={officer.id} style={{ padding: "15px", backgroundColor: "white", borderRadius: "8px", border: "1px solid #e2e8f0" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <div>
                    <h4 style={{ margin: "0 0 5px 0", color: "#1a365d" }}>{officer.name}</h4>
                    <p style={{ margin: "2px 0", fontSize: "14px", color: "#666" }}>{officer.rank} | {officer.department}</p>
                    <p style={{ margin: "2px 0", fontSize: "12px", color: "#10b981" }}>Last seen: {officer.lastUpdate.toLocaleTimeString()}</p>
                  </div>
                  <div style={{ width: "40px", height: "40px", backgroundColor: getOfficerColor(officer.hierarchyLevel), borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "16px", color: "white", fontWeight: "bold" }}>
                    {officer.rank.charAt(0).toUpperCase()}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {!loading && officerLocations.length === 0 && (
        <div style={{ padding: "40px", textAlign: "center", backgroundColor: "#fff3cd", borderRadius: "8px", border: "1px solid #ffeaa7", marginTop: "20px" }}>
          <p style={{ color: "#856404", fontSize: "16px", margin: "0" }}>No officers currently on duty.</p>
        </div>
      )}
    </div>
  );
};

export default RealtimeMonitor;
