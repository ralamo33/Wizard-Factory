import { deleteDatabaseAsync } from "expo-sqlite";

// Only the retired demo owned this file. A fresh installation has nothing to delete.
export const clearLegacyQueue = async (): Promise<void> => deleteDatabaseAsync("oaths.db").catch(() => undefined);
