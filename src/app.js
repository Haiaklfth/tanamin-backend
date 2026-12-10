import express from "express";
import cors from "cors";
import { createApplicationContainer } from "./container.js";
import { createApiRoutes } from "./routes/index.js";
import { errorHandler } from "./middleware/errorHandler.js";

const app = express();
const controllers = createApplicationContainer();

app.use(cors());
app.use(express.json());
app.use(createApiRoutes(controllers));
app.use(errorHandler);

export default app;
