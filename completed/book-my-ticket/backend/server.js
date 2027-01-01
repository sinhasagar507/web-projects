import app from "./src/app.js";
import { env } from "./src/common/config/env.js";
import { verifyDatabaseConnection } from "./src/common/config/db.js";
import {
  errorHandler,
  notFoundHandler,
} from "./src/common/middleware/error.middleware.js";

app.use(notFoundHandler);
app.use(errorHandler);

async function startServer() {
  try {
    const dbStatus = await verifyDatabaseConnection();
    console.log("Database connected at:", dbStatus.now);

    app.listen(env.port, () => {
      console.log(`Backend server listening on port ${env.port}`);
    });
  } catch (error) {
    console.error("Failed to start backend server", error);
    process.exit(1);
  }
}

startServer();
