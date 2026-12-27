import type { NextFunction, Request, Response } from 'express';
import type { Prisma, Staff, StaffRole } from '@prisma/client';
import { z } from 'zod';

export type Permission =
  | 'cars.view' | 'cars.moderate' | 'cars.vin' | 'cars.export'
  | 'users.view' | 'users.suspend' | 'users.export'
  | 'money.view' | 'log.view' | 'staff.manage';

export const PERMISSIONS: Record<StaffRole, Permission[]> = {
  OWNER: ['cars.view', 'cars.moderate', 'cars.vin', 'cars.export', 'users.view', 'users.suspend', 'users.export', 'money.view', 'log.view', 'staff.manage'],
  MANAGER: ['cars.view', 'cars.moderate', 'cars.vin', 'cars.export', 'users.view', 'users.suspend', 'users.export', 'money.view', 'log.view'],
  SUPPORT: ['cars.view', 'cars.moderate', 'users.view'],
  FINANCE: ['users.view', 'money.view'],
};

export interface AdminRequest extends Request {
  staff?: Staff;
  sessionId?: string;
}

export const allowed = (req: AdminRequest, permission: Permission) =>
  PERMISSIONS[req.staff!.role].includes(permission);

export class AdminError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

/** Runs a handler and turns whatever it throws into a clear reply. */
export const handle =
  (work: (req: AdminRequest, res: Response) => Promise<unknown>) =>
  async (req: Request, res: Response) => {
    try {
      const body = await work(req as AdminRequest, res);
      if (!res.headersSent) res.json(body ?? { ok: true });
    } catch (err) {
      if (err instanceof AdminError) res.status(err.status).json({ error: err.message });
      else if (err instanceof z.ZodError) res.status(400).json({ error: err.issues[0].message });
      else {
        console.error('Admin request failed:', err);
        res.status(500).json({ error: 'Something went wrong. Please try again.' });
      }
    }
  };

export const requires =
  (permission: Permission) => (req: Request, res: Response, next: NextFunction) => {
    if (allowed(req as AdminRequest, permission)) next();
    else res.status(403).json({ error: 'Your role does not allow this.' });
  };

type LogTarget = { type: 'car' | 'user' | 'staff' | 'payment'; id: string; label: string };

/** Call inside the same transaction as the change, so neither exists without the other. */
export function writeLog(
  db: Prisma.TransactionClient,
  req: Request,
  staff: Pick<Staff, 'id' | 'fullName'>,
  action: string,
  target?: LogTarget,
  reason?: string
) {
  return db.adminLog.create({
    data: {
      staffId: staff.id,
      staffName: staff.fullName,
      action,
      targetType: target?.type,
      targetId: target?.id,
      targetLabel: target?.label,
      reason,
      // IPv4 addresses often arrive in IPv6 form
      ip: req.ip?.replace(/^::ffff:/, ''),
    },
  });
}
