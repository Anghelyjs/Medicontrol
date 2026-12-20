import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Medicontrol",
    short_name: "Medicontrol",
    description: "Controla tus medicamentos y recibe recordatorios.",
    start_url: "/hoy",
    display: "standalone",
    background_color: "#f8fafc",
    theme_color: "#0d9488",
    lang: "es",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
