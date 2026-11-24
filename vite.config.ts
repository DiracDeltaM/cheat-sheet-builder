import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  // Relative asset paths, so the built site works under any folder, such as
  // GitHub Pages' /cheat-sheet-builder/.
  base: "./",
  build: {
    rolldownOptions: {
      output: {
        // KaTeX and React in files of their own: the app's own code stays small,
        // and the libraries, which rarely change, stay cached between deploys.
        codeSplitting: {
          groups: [
            { name: "katex", test: /node_modules[\\/]katex/ },
            { name: "react", test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
          ],
        },
      },
    },
  },
  // The library is saved per address, port included, so another port would open an empty library.
  // Fail loudly instead of quietly moving to a different port.
  server: { port: 5173, strictPort: true },
});
