import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";
import fs from "fs";

export default defineConfig({
  plugins: [react()],
  // 大套件與較晚才會被掃到的依賴先預打包, 避免開到一半又重新打包 (舊 chunk 消失會白畫面)
  optimizeDeps: {
    include: [
      "three",
      "three-stdlib",
      "@react-three/fiber",
      "@react-three/drei",
      "@gltf-transform/core",
      "@gltf-transform/extensions",
      "@gltf-transform/functions",
      "meshoptimizer",
      "react-konva",
      "recharts",
      "exceljs",
      "pdfjs-dist/legacy/build/pdf.mjs",
      "react-draggable",
    ],
  },
  server: {
    host: "0.0.0.0",
  },
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "src"),
    },
  },
});
