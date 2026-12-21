// Smooth SVG spinner. `full` centers it in a padded block for page-level loading.
export default function Spinner({ size = 22, full = false, label }) {
  const ring = (
    <svg className="spinner" width={size} height={size} viewBox="0 0 50 50" aria-label="Loading">
      <circle className="spinner-track" cx="25" cy="25" r="20" fill="none" strokeWidth="5" />
      <circle className="spinner-head" cx="25" cy="25" r="20" fill="none" strokeWidth="5" />
    </svg>
  );
  if (full) {
    return (
      <div className="spinner-full">
        {ring}
        {label && <span>{label}</span>}
      </div>
    );
  }
  return ring;
}
