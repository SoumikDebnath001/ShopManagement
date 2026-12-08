import mongoose from "mongoose";
import chalk from "chalk";
import config from "./config.js";

const isProduction = config.NODE_ENV === "production";

// Pool and timeout settings. Timeouts make a broken connection fail fast
// instead of hanging requests forever. Pool limits stop one instance from
// using up the Atlas or cluster connection limit.
const DATABASE_OPTIONS = {
  serverSelectionTimeoutMS: 10_000, // give up finding a server after 10s
  socketTimeoutMS: 45_000,          // close sockets that sit idle mid-query
  maxPoolSize: 10,                  // cap concurrent connections per instance
  maxIdleTimeMS: 30_000,            // release unused connections
  autoIndex: !isProduction,         // building indexes at boot can lock big collections in prod
};

// Retry settings for the first connection, so a brief outage at boot
// (Docker or Kubernetes start order) does not crash the app.
const MAX_RETRIES = 5;
const BASE_DELAY_MS = 1_000;

// Fail immediately when queries run without a connection, instead of
// silently queueing them in memory until a timeout.
mongoose.set("bufferCommands", false);
// Ignore query filter fields that are not in the schema. This blocks
// NoSQL-injection style filters built from unexpected user input.
mongoose.set("strictQuery", true);
// Block "$" operators (for example { $gt: "" }) inside query filters built from user input.
mongoose.set("sanitizeFilter", true);

// Shared promise so concurrent callers reuse one in-flight connection attempt.
let connectionPromise = null;
let listenersAttached = false;

// Hide credentials in any text before it is logged. Driver errors can
// contain the full connection string, password included.
const redact = (text = "") =>
  String(text).replace(/(mongodb(?:\+srv)?:\/\/)[^@/\s]+@/gi, "$1****:****@");

// Validate the connection string up front so misconfiguration is reported
// clearly instead of as a confusing driver error.
const getDatabaseUrl = () => {
  const uri = config.DATABASE_URL?.trim();

  if (!uri) {
    throw new Error("DATABASE_URL (MONGODB_URI) is missing.");
  }
  if (!/^mongodb(?:\+srv)?:\/\//i.test(uri)) {
    throw new Error("Invalid DATABASE_URL. Expected mongodb:// or mongodb+srv://.");
  }
  return uri;
};

// Connection lifecycle events, used for runtime monitoring. They are attached
// once, inside a function rather than at import time, so tests or repeated
// imports never register duplicate listeners. chalk turns colour off by itself
// when output is not a terminal (for example when piped to a log collector),
// so production logs stay clean.
const attachConnectionListeners = () => {
  if (listenersAttached) return;
  listenersAttached = true;

  const { connection } = mongoose;

  connection.on("connected", () =>
    console.info(chalk.green.bold(`🟢 MongoDB connected → ${connection.name}`))
  );
  connection.on("disconnected", () =>
    console.warn(chalk.yellow.bold("🟡 MongoDB disconnected"))
  );
  connection.on("reconnected", () =>
    console.info(chalk.green.bold("🟢 MongoDB reconnected"))
  );
  connection.on("error", (error) =>
    console.error(chalk.red.bold("🔴 MongoDB error:"), chalk.red(redact(error.message)))
  );
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Connect with bounded exponential backoff (1s, 2s, 4s, ...). The final
// error is rethrown so the caller decides whether to exit the process.
const connectWithRetry = async (uri) => {
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      console.info(chalk.blue(`🔄 Connecting to MongoDB (attempt ${attempt}/${MAX_RETRIES})...`));
      await mongoose.connect(uri, DATABASE_OPTIONS);
      return;
    } catch (error) {
      if (attempt === MAX_RETRIES) throw error;

      const delay = BASE_DELAY_MS * 2 ** (attempt - 1);
      console.warn(
        chalk.yellow(`⚠️  Attempt ${attempt} failed: ${redact(error.message)}. Retrying in ${delay}ms`)
      );
      await sleep(delay);
    }
  }
};

// Public entry point. Safe to call more than once and safe to call concurrently.
const connectToDatabase = async () => {
  if (mongoose.connection.readyState === 1) return mongoose.connection;

  if (!connectionPromise) {
    attachConnectionListeners();
    connectionPromise = connectWithRetry(getDatabaseUrl()).finally(() => {
      connectionPromise = null; // allow a fresh attempt after a failure
    });
  }

  await connectionPromise;
  return mongoose.connection;
};

// Close the pool cleanly when the app shuts down (call it from SIGINT or
// SIGTERM handlers) so in-flight operations finish and the server is not
// left holding dead sockets.
export const disconnectFromDatabase = async () => {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect(); // the "disconnected" listener logs this
  }
};

// Lightweight check for /health or readiness probes. A ping confirms the
// server really answers, which readyState alone cannot show.
export const isDatabaseHealthy = async () => {
  try {
    await mongoose.connection.db?.admin().ping();
    return mongoose.connection.readyState === 1;
  } catch {
    return false;
  }
};

export default connectToDatabase;
