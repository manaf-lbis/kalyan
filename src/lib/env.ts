/**
 * Validated server-side environment configuration.
 * Never import this module in Client Components.
 */
export interface ServerEnv {
  mongodbUri: string;
  workspaceKey: string;
  quickUnlockPin: string;
  isProduction: boolean;
}

export function getServerEnv(): ServerEnv {
  const mongodbUri = process.env.MONGODB_URI;
  const workspaceKey = process.env.WORKSPACE_KEY;
  const quickUnlockPin = process.env.QUICK_UNLOCK_PIN ?? "888888";

  if (!mongodbUri) {
    throw new Error("Missing required environment variable: MONGODB_URI");
  }
  if (!workspaceKey || workspaceKey.length < 16) {
    throw new Error(
      "Missing or weak environment variable: WORKSPACE_KEY (must be at least 16 chars)"
    );
  }
  if (!/^\d{6}$/.test(quickUnlockPin)) {
    throw new Error("QUICK_UNLOCK_PIN must be exactly 6 numeric digits");
  }

  return {
    mongodbUri,
    workspaceKey,
    quickUnlockPin,
    isProduction: process.env.NODE_ENV === "production",
  };
}
