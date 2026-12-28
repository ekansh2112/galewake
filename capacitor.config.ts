import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "tech.projectbase.galewake",
  appName: "Galewake",
  webDir: "dist",
  backgroundColor: "#07141c",
  server: {
    androidScheme: "https",
  },
  android: {
    allowMixedContent: false,
    backgroundColor: "#07141c",
  },
};

export default config;
