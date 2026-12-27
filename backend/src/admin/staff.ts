import { Router } from 'express';
import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../config/db';
import { AdminError, AdminRequest, handle, requires, writeLog } from './http';
import { PAGE_SIZE, contains, paging, searchText } from './lists';
import { freshCredentials } from './secrets';

const router = Router();

const ROLE = z.enum(['OWNER', 'MANAGER', 'SUPPORT', 'FINANCE']);

router.get('/staff', requires('staff.manage'), handle(async () => {
  const rows = await prisma.staff.findMany({ orderBy: { createdAt: 'asc' } });
  return {
    rows: rows.map((s) => ({
      id: s.id, fullName: s.fullName, email: s.email, role: s.role, lastLoginAt: s.lastLoginAt,
      status: s.disabledAt ? 'disabled' : s.totpConfirmedAt ? 'active' : 'invited',
    })),
  };
}));

router.post('/staff', requires('staff.manage'), handle(async (req) => {
  const body = z.object({
    fullName: z.string().trim().min(2, 'Enter their full name.').max(80),
    email: z.string().trim().toLowerCase().email('Enter a valid email address.'),
    role: ROLE,
  }).parse(req.body);
  if (await prisma.staff.findUnique({ where: { email: body.email } })) {
    throw new AdminError(409, 'That email already has a staff account.');
  }
  const { temporaryPassword, data } = await freshCredentials();
  await prisma.$transaction(async (tx) => {
    const staff = await tx.staff.create({ data: { ...body, ...data } });
    await writeLog(tx, req, req.staff!, `Added staff as ${body.role}`, { type: 'staff', id: staff.id, label: staff.fullName });
  });
  return { temporaryPassword };
}));

/** Owners cannot change themselves here, so there is always one left. */
async function otherStaff(req: AdminRequest) {
  const staff = await prisma.staff.findUnique({ where: { id: String(req.params.id) } });
  if (!staff) throw new AdminError(404, 'Staff member not found.');
  if (staff.id === req.staff!.id) throw new AdminError(400, 'You cannot change your own account here.');
  return { staff, target: { type: 'staff' as const, id: staff.id, label: staff.fullName } };
}

router.post('/staff/:id/role', requires('staff.manage'), handle(async (req) => {
  const { role } = z.object({ role: ROLE }).parse(req.body);
  const { staff, target } = await otherStaff(req);
  await prisma.$transaction(async (tx) => {
    await tx.staff.update({ where: { id: staff.id }, data: { role } });
    await writeLog(tx, req, req.staff!, `Changed role from ${staff.role} to ${role}`, target);
  });
}));

router.post('/staff/:id/disable', requires('staff.manage'), handle(async (req) => {
  const { staff, target } = await otherStaff(req);
  await prisma.$transaction(async (tx) => {
    await tx.staff.update({ where: { id: staff.id }, data: { disabledAt: new Date() } });
    await tx.staffSession.deleteMany({ where: { staffId: staff.id } });
    await writeLog(tx, req, req.staff!, 'Turned off staff account', target);
  });
}));

/** For a lost phone or forgotten password, and to turn an account back on. */
router.post('/staff/:id/reset', requires('staff.manage'), handle(async (req) => {
  const { staff, target } = await otherStaff(req);
  const { temporaryPassword, data } = await freshCredentials();
  await prisma.$transaction(async (tx) => {
    await tx.staff.update({ where: { id: staff.id }, data });
    await tx.staffSession.deleteMany({ where: { staffId: staff.id } });
    await writeLog(tx, req, req.staff!, 'Reset staff sign-in', target);
  });
  return { temporaryPassword };
}));

// ============== ACTIVITY LOG ==============

router.get('/log', requires('log.view'), handle(async (req) => {
  const { page, ...range } = paging(req);
  const q = searchText(req);
  const where: Prisma.AdminLogWhereInput = q
    ? { OR: [{ staffName: contains(q) }, { action: contains(q) }, { targetLabel: contains(q) }] }
    : {};
  const [rows, total] = await Promise.all([
    prisma.adminLog.findMany({ where, ...range, orderBy: [{ createdAt: 'desc' }, { id: 'asc' }] }),
    prisma.adminLog.count({ where }),
  ]);
  return { rows, total, page, pageSize: PAGE_SIZE };
}));

export default router;
