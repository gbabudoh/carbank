import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { isAccountOpen } from '../services/accountStatus';

export interface AuthRequest extends Request {
  userId?: string;
}

export async function authenticate(req: AuthRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Missing token' });
    return;
  }

  let userId: unknown;
  try {
    userId = (jwt.verify(header.slice(7), process.env.JWT_SECRET!) as { userId?: unknown }).userId;
  } catch {
    // Handled below, with tokens that name nobody
  }
  if (typeof userId !== 'string') {
    res.status(401).json({ error: 'Invalid token' });
    return;
  }

  try {
    if (!(await isAccountOpen(userId))) {
      res.status(401).json({ error: 'This account is not active' });
      return;
    }
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
    return;
  }
  req.userId = userId;
  next();
}
