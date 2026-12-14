import type { Role } from '@rmlab/shared';
import type { TenantDb } from './db';

declare global {
  namespace Express {
    interface Request {
      auth?: { userId: string; tenantId: string | null; role: Role };
      db?: TenantDb;
    }
  }
}

export {};
