import 'dotenv/config';
import { prisma } from '../config/db';
import { freshCredentials } from '../admin/secrets';

/**
 * Makes the first dashboard owner, or lets an owner back in who lost their
 * phone or password:  npm run admin:owner -- you@example.com "Your Name"
 */
async function main() {
  const email = process.argv[2]?.trim().toLowerCase();
  const fullName = process.argv[3]?.trim();
  if (!email?.includes('@') || !fullName) {
    console.error('Usage: npm run admin:owner -- you@example.com "Your Name"');
    process.exitCode = 1;
    return;
  }
  const { temporaryPassword, data } = await freshCredentials();
  await prisma.$transaction(async (tx) => {
    const staff = await tx.staff.upsert({
      where: { email },
      create: { email, fullName, role: 'OWNER', ...data },
      update: { role: 'OWNER', ...data },
    });
    await tx.staffSession.deleteMany({ where: { staffId: staff.id } });
    await tx.adminLog.create({
      data: {
        staffId: staff.id, staffName: 'Server', action: 'Created or reset owner from the server',
        targetType: 'staff', targetId: staff.id, targetLabel: staff.fullName,
      },
    });
  });
  console.log(`\nOwner ready: ${email}\nTemporary password: ${temporaryPassword}\n`);
  console.log('Sign in at /admin. You will choose your own password there.');
}

main()
  .catch((err) => { console.error(err); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
