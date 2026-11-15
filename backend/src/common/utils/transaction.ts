import mongoose, { ClientSession } from "mongoose";

let cachedReplicaSetSupport: boolean | null = null;

/**
 * Probes whether the connected MongoDB topology supports multi-document ACID
 * transactions (replica set member or mongos). Caches the result for process lifetime.
 */
export async function supportsTransactions(): Promise<boolean> {
  if (cachedReplicaSetSupport !== null) {
    return cachedReplicaSetSupport;
  }

  if (mongoose.connection.readyState !== 1 || !mongoose.connection.db) {
    return false;
  }

  try {
    const hello = await mongoose.connection.db.admin().command({ hello: 1 });
    const isReplicaOrMongos = Boolean(
      hello?.setName || hello?.msg === "isdbgrid"
    );
    cachedReplicaSetSupport = isReplicaOrMongos;
    return isReplicaOrMongos;
  } catch {
    cachedReplicaSetSupport = false;
    return false;
  }
}

/**
 * Runs `fn` inside a MongoDB transaction when running against a replica set / mongos,
 * and falls back to non-transactional execution (`session = undefined`) on standalone
 * `mongod` instances such as single-node local Docker containers.
 */
export async function runInTransaction<T>(
  fn: (session?: ClientSession) => Promise<T>
): Promise<T> {
  if (!(await supportsTransactions())) {
    return fn(undefined);
  }

  const session = await mongoose.startSession();
  try {
    let result!: T;
    await session.withTransaction(async () => {
      result = await fn(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}

/**
 * Resets cached topology detection (intended for tests).
 */
export function resetTransactionSupportCache(): void {
  cachedReplicaSetSupport = null;
}

