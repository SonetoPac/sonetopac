import 'server-only';
import mongoose from 'mongoose';
import { getEnv } from '@/lib/env';
import { AppError } from '@/lib/errors';

interface MongooseCache {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
}

declare global {
  var __mongooseCache: MongooseCache | undefined;
}

const cached: MongooseCache = global.__mongooseCache ?? { conn: null, promise: null };
global.__mongooseCache = cached;

export async function connectDB(): Promise<typeof mongoose> {
  if (cached.conn && mongoose.connection.readyState === 1) {
    return cached.conn;
  }

  if (!cached.promise) {
    const env = getEnv();
    const uri = env.MONGODB_URI;
    if (!uri) {
      throw new AppError(
        'SERVICE_UNAVAILABLE',
        'Banco de dados não configurado (MONGODB_URI ausente).'
      );
    }

    cached.promise = mongoose.connect(uri, {
      dbName: env.MONGODB_DATABASE,
      maxPoolSize: 10,
      minPoolSize: 1,
      serverSelectionTimeoutMS: 5000,
      socketTimeoutMS: 30000,
    });
  }

  try {
    cached.conn = await cached.promise;
    return cached.conn;
  } catch {
    cached.promise = null;
    cached.conn = null;
    throw new AppError(
      'SERVICE_UNAVAILABLE',
      'Banco de dados indisponível. Verifique MONGODB_URI e acesso de rede no Atlas.'
    );
  }
}
