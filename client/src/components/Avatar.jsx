export default function Avatar({ user, size = "md", className = "" }) {
  const sz = size === "sm" ? "sm" : size === "lg" ? "lg" : size === "xl" ? "xl" : "";
  const cls = `avatar ${sz} ${className}`.trim();
  if (user?.avatarUrl) {
    return (
      <span
        className={cls}
        style={{ backgroundImage: `url(${user.avatarUrl})`, backgroundSize: "cover", backgroundPosition: "center" }}
      />
    );
  }
  return (
    <span className={cls} style={{ background: user?.avatarColor || "#5b4bd8" }}>
      {user?.name?.[0]?.toUpperCase() || "?"}
    </span>
  );
}
