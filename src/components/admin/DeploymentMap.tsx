import React, { useState, useCallback } from "react";
import { GoogleMap, LoadScript, Polygon } from "@react-google-maps/api";
import type { Libraries } from "@react-google-maps/api";

const containerStyle = {
  width: "100%",
  height: "400px",
};

// Default center for Goa, India
const center = {
  lat: 15.4989,
  lng: 73.8278,
};

const libraries: Libraries = ["drawing"];

const DeploymentMap: React.FC = () => {
  const [path, setPath] = useState<google.maps.LatLngLiteral[]>([]);

  const onMapClick = useCallback((e: google.maps.MapMouseEvent) => {
    if (e.latLng) {
      setPath((currentPath) => [
        ...currentPath,
        { lat: e.latLng!.lat(), lng: e.latLng!.lng() },
      ]);
    }
  }, []);

  const handleClearPolygon = () => {
    setPath([]);
  };

  return (
    <LoadScript
      googleMapsApiKey={import.meta.env.VITE_GOOGLE_MAPS_API_KEY || ""}
      libraries={libraries}
    >
      <GoogleMap
        mapContainerStyle={containerStyle}
        center={center}
        zoom={12}
        onClick={onMapClick}
        options={{
          mapId: "goa-police-map", // Required for Advanced Markers
        }}
      >
        {path.length > 0 && (
          <Polygon paths={path} editable={true} draggable={true} />
        )}
      </GoogleMap>
      <button onClick={handleClearPolygon} style={{ marginTop: "10px" }}>
        Clear Polygon
      </button>
    </LoadScript>
  );
};

export default DeploymentMap;
