import type { IncomingMessage, ServerResponse } from "node:http";
import type { FastifyInstance } from "fastify";
import { createApp } from "../server/src/app.js";
import { getStorage } from "../server/src/storage/index.js";

let cached: Promise<FastifyInstance> | null = null;

async function getApp(): Promise<FastifyInstance> {
  if (cached) return cached;
  cached = (async () => {
    const storage = getStorage();
    const app = await createApp(storage);
    await app.ready();
    return app;
  })();
  try {
    return await cached;
  } catch (err) {
    cached = null;
    throw err;
  }
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const app = await getApp();
  app.server.emit("request", req, res);
}
