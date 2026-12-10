import { type User, userSchema } from "@app/domain";
import { TRPCClientError } from "@trpc/client";
import { randomUUID } from "expo-crypto";
import * as Network from "expo-network";
import * as SQLite from "expo-sqlite";
import { AppState } from "react-native";

import { clientFor, type Session } from "./session.ts";

interface Pending {
  id: string;
  payload: string;
}

async function openQueue(): Promise<SQLite.SQLiteDatabase> {
  const db = await SQLite.openDatabaseAsync("oaths.db");

  await db.execAsync("CREATE TABLE IF NOT EXISTS pending (id TEXT PRIMARY KEY, owner TEXT NOT NULL, payload TEXT NOT NULL)");

  return db;
}

const connection: { database?: Promise<SQLite.SQLiteDatabase> } = {};
const queue = async (): Promise<SQLite.SQLiteDatabase> =>
  (connection.database ??= openQueue().catch(async (error: unknown) => {
    delete connection.database;

    return Promise.reject(error instanceof Error ? error : new Error("Could not open the queue."));
  }));

export function startOathSync(
  session: Session,
  onCount: (count: number) => void,
  onDelivered: () => void,
  onExpired: () => void,
  onError: (message: string) => void,
): Readonly<{ submit: (user: User) => Promise<void>; stop: () => void }> {
  const state = { isActive: true, isRunning: false, shouldRepeat: false };
  const client = clientFor(session);

  function notifyDelivered(): void {
    if (state.isActive) {
      onDelivered();
    }
  }

  async function refreshCount(): Promise<void> {
    const count = await (await queue()).getFirstAsync<{ n: number }>("SELECT COUNT(*) AS n FROM pending WHERE owner = ?", session.owner);

    if (state.isActive) {
      onCount(count?.n ?? 0);
    }
  }

  async function sync(): Promise<void> {
    if (!state.isActive || AppState.currentState === "background") {
      return;
    }

    if (state.isRunning) {
      state.shouldRepeat = true;

      return;
    }

    state.isRunning = true;

    const deliver = async (): Promise<void> => {
      await refreshCount();
      const network = await Network.getNetworkStateAsync();

      if (network.isConnected !== true || network.isInternetReachable === false) {
        return;
      }

      const db = await queue();
      const rows = await db.getAllAsync<Pending>("SELECT id, payload FROM pending WHERE owner = ? ORDER BY rowid", session.owner);

      await rows.reduce(async (previous, row) => {
        await previous;

        if (!state.isActive) {
          return;
        }

        await client.createUser.mutate({ ...userSchema.parse(JSON.parse(row.payload)), submissionId: row.id });
        await db.runAsync("DELETE FROM pending WHERE id = ? AND owner = ?", row.id, session.owner);

        notifyDelivered();
      }, Promise.resolve());

      await refreshCount();
    };

    await deliver()
      .catch((error: unknown) => {
        if (
          state.isActive &&
          error instanceof TRPCClientError &&
          typeof error.data === "object" &&
          error.data !== null &&
          Reflect.get(error.data, "code") === "UNAUTHORIZED"
        ) {
          onExpired();
        } else if (state.isActive) {
          onError("Oath sync is unavailable. Pending oaths will retry automatically.");
        }
      })
      .finally(() => {
        state.isRunning = false;

        if (state.isActive && state.shouldRepeat) {
          state.shouldRepeat = false;
          void sync();
        }
      });
  }

  const network = Network.addNetworkStateListener(() => void sync());
  const app = AppState.addEventListener("change", (appState) => {
    if (appState === "active") {
      void sync();
    }
  });
  const timer = setInterval(() => void sync(), 30000);

  void sync();

  return {
    async submit(user: User): Promise<void> {
      const payload = JSON.stringify(userSchema.parse(user));

      await (await queue()).runAsync("INSERT INTO pending (id,owner,payload) VALUES (?,?,?)", randomUUID(), session.owner, payload);
      void sync();
    },
    stop(): void {
      state.isActive = false;
      clearInterval(timer);
      network.remove();
      app.remove();
    },
  };
}
