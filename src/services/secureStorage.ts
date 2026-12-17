import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

export interface SecureStorageDriver {
  isAvailable(): Promise<boolean>;
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  deleteItem(key: string): Promise<void>;
}

let customDriver: SecureStorageDriver | null = null;

/** Overrides the secure storage backend (intended for unit tests). */
export function setSecureStorageDriver(driver: SecureStorageDriver | null): void {
  customDriver = driver;
}

const nativeDriver: SecureStorageDriver = {
  async isAvailable(): Promise<boolean> {
    if (Platform.OS === "web") {
      return false;
    }
    // Jest mocks expo-secure-store as no-ops; use explicit setSecureStorageDriver() in tests.
    if (typeof process !== "undefined" && process.env?.JEST_WORKER_ID !== undefined) {
      return false;
    }
    try {
      return (await SecureStore.isAvailableAsync()) === true;
    } catch {
      return false;
    }
  },
  async getItem(key: string): Promise<string | null> {
    return SecureStore.getItemAsync(key);
  },
  async setItem(key: string, value: string): Promise<void> {
    await SecureStore.setItemAsync(key, value);
  },
  async deleteItem(key: string): Promise<void> {
    await SecureStore.deleteItemAsync(key);
  },
};

function resolveDriver(): SecureStorageDriver {
  return customDriver ?? nativeDriver;
}

/** Reads a value from Keychain/Keystore when available; returns null if unavailable or missing. */
export async function getSecureItem(key: string): Promise<string | null> {
  const driver = resolveDriver();
  if (!(await driver.isAvailable())) {
    return null;
  }
  return driver.getItem(key);
}

/** Writes a value to Keychain/Keystore; returns true if persisted securely, false if unavailable. */
export async function setSecureItem(key: string, value: string): Promise<boolean> {
  const driver = resolveDriver();
  if (!(await driver.isAvailable())) {
    return false;
  }
  await driver.setItem(key, value);
  return true;
}

/** Deletes a value from Keychain/Keystore if available. */
export async function deleteSecureItem(key: string): Promise<void> {
  const driver = resolveDriver();
  if (!(await driver.isAvailable())) {
    return;
  }
  await driver.deleteItem(key);
}
