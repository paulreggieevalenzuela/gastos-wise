"use client";

import { useEffect } from "react";

/**
 * Last-resort screen if the root layout itself fails (it replaces <html>,
 * so no app styles are guaranteed — inline styles only).
 */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("[app] root error", error.digest ?? "", error);
  }, [error]);

  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100dvh",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 16,
          padding: 24,
          textAlign: "center",
          fontFamily: "system-ui, -apple-system, sans-serif",
          background: "#F3F6F4",
          color: "#16201C",
        }}
      >
        <div style={{ fontSize: 20, fontWeight: 800 }}>GastosWise couldn&rsquo;t load</div>
        <div style={{ fontSize: 14, color: "#5A6B64", maxWidth: 320 }}>
          Your data is safe. Check your connection and try again.
        </div>
        <button
          onClick={reset}
          style={{
            height: 44,
            padding: "0 20px",
            borderRadius: 12,
            border: 0,
            background: "#1F6F54",
            color: "#fff",
            fontWeight: 600,
            fontSize: 14,
          }}
        >
          Try again
        </button>
      </body>
    </html>
  );
}
