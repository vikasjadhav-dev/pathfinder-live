import GoogleMapEngine from "./map-engines/GoogleMapEngine.jsx";
const MAP_ENGINE = "google";
const engines = { google: GoogleMapEngine };
export default function MapWrapper(props) {
  const Engine = engines[MAP_ENGINE];
  return <Engine {...props} />;
}
