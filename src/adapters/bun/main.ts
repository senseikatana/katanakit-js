import { defineApiConfig } from "@/core/services/http.service.js";

import { dummyJsonApiConfig } from "./dummyjson.service.js";
import { onBunStart } from "./server.js";

defineApiConfig(dummyJsonApiConfig);

const server = onBunStart(Number(process.env.PORT ?? 3000), process.env.HOST ?? "localhost");
console.log(`Server running at ${server.url}`);
