import { copyFileSync } from "node:fs";

copyFileSync("packages/ui/dist/styles.css", "dist/styles.css");
