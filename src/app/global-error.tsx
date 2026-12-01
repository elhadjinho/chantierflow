"use client";
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="fr">
      <body
        style={{
          margin: 0,
          display: "flex",
          minHeight: "100vh",
          alignItems: "center",
          justifyContent: "center",
          background: "#F4F5F7",
          fontFamily: "system-ui, sans-serif",
          textAlign: "center",
          padding: "16px",
        }}
      >
        <div>
          <div style={{ fontSize: 64, marginBottom: 16 }}>⚠️</div>
          <h1 style={{ fontSize: 24, fontWeight: 800, color: "#0F172A", margin: "0 0 8px" }}>
            Erreur critique
          </h1>
          <p style={{ fontSize: 14, color: "#687771", margin: "0 0 24px", maxWidth: 360 }}>
            Une erreur inattendue s&apos;est produite. Veuillez rafraîchir la page.
            {error.digest && (
              <span style={{ display: "block", fontFamily: "monospace", fontSize: 12, color: "#94A3B8", marginTop: 4 }}>
                Ref : {error.digest}
              </span>
            )}
          </p>
          <button
            onClick={reset}
            style={{
              background: "#0F172A",
              color: "#fff",
              border: "none",
              borderRadius: 12,
              padding: "12px 24px",
              fontSize: 14,
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            Rafraîchir
          </button>
        </div>
      </body>
    </html>
  );
}