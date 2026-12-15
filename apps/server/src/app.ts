import http from 'node:http';
import express from 'express';
import cors from 'cors';
import { randomBytes } from 'node:crypto';
import { Server } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { ROOM_NAME } from '@gbj/shared';
import { config } from './config';
import type { Store } from './persistence/types';
import { FileStore } from './persistence/fileStore';
import { SupabaseStore } from './persistence/supabaseStore';
import { WorldRoom } from './rooms/WorldRoom';
import { createApi } from './api';

export function makeStore(): Store {
  return config.store === 'supabase'
    ? new SupabaseStore(config.supabaseUrl, config.supabaseServiceKey, config.supabaseAnonKey)
    : new FileStore(config.dataDir);
}

/** Cria a conta de administrador na primeira execução. */
async function bootstrapAdmin(store: Store) {
  const users = await store.listUsers();
  if (users.some((u) => u.role === 'admin')) return;
  const username = process.env.ADMIN_BOOTSTRAP_USER ?? 'admin';
  const password = process.env.ADMIN_BOOTSTRAP_PASSWORD ?? randomBytes(9).toString('base64url');
  await store.createUser({ username, password, displayName: 'Administrador', role: 'admin', character: null });
  console.log(`[gbj] Conta de administrador criada: usuário "${username}"` + (process.env.ADMIN_BOOTSTRAP_PASSWORD ? '' : ` senha "${password}" (troque depois)`));
}

export async function startServer(opts: { port?: number; store?: Store } = {}) {
  const store = opts.store ?? makeStore();
  await store.init();
  await bootstrapAdmin(store);
  WorldRoom.store = store;

  const app = express();
  app.set('trust proxy', 1);
  app.use(cors({ origin: config.corsOrigin === '*' ? true : config.corsOrigin.split(',') }));
  app.use('/api', createApi(store));

  const server = http.createServer(app);
  const gameServer = new Server({ transport: new WebSocketTransport({ server }) });
  gameServer.define(ROOM_NAME, WorldRoom).filterBy(['groupId']);

  const port = opts.port ?? config.port;
  await gameServer.listen(port);
  return { gameServer, store, port };
}
