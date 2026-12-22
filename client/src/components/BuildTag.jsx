// Version + build timestamp are injected by Vite at build time (see vite.config.js).
// Bump "version" in package.json with each meaningful change; the build date
// updates automatically on every deploy/build.
const VERSION = typeof __APP_VERSION__ !== "undefined" ? __APP_VERSION__ : "dev";
const BUILD_TIME = typeof __BUILD_TIME__ !== "undefined" ? __BUILD_TIME__ : null;

export default function BuildTag() {
  const built = BUILD_TIME
    ? new Date(BUILD_TIME).toLocaleString(undefined, {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "local dev";

  return (
    <span className="build-tag" title={`Built ${BUILD_TIME || "locally"}`}>
      <span className="build-dot" />
      v{VERSION} · {built}
    </span>
  );
}
