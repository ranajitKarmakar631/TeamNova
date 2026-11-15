import mongoose from "mongoose";
import { config } from "./app.config";
import { logger } from "../common/utils/logger";

/**
 * Connects Mongoose to MongoDB with production pool sizing and explicit timeouts.
 */
const connectDatabase = async (): Promise<void> => {
  try {
    await mongoose.connect(config.MONGO_URI, {
      maxPoolSize: Number(process.env.MONGO_MAX_POOL_SIZE ?? 20),
      minPoolSize: Number(process.env.MONGO_MIN_POOL_SIZE ?? 2),
      serverSelectionTimeoutMS: Number(
        process.env.MONGO_SERVER_SELECTION_TIMEOUT_MS ?? 5000
      ),
      socketTimeoutMS: Number(process.env.MONGO_SOCKET_TIMEOUT_MS ?? 45000),
      connectTimeoutMS: Number(process.env.MONGO_CONNECT_TIMEOUT_MS ?? 10000),
      autoIndex: config.NODE_ENV !== "production",
    });
    logger.info("mongodb_connected", { host: mongoose.connection.host });
  } catch (error) {
    logger.error("mongodb_connection_failed", { error });
    process.exit(1);
  }
};

/**
 * Gracefully closes the Mongoose connection pool.
 */
export const disconnectDatabase = async (): Promise<void> => {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.connection.close();
  }
};

export default connectDatabase;
