import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';
import { hashVin } from '../src/services/vinDecoder';

const prisma = new PrismaClient();

const PASSWORD = 'demo1234';
const DAY = 24 * 60 * 60 * 1000;

// Placeholder footage from Google's public sample-video bucket. Several of
// these are genuine car clips, which is as close to real walkaround videos as
// we can get without uploading our own to MinIO.
const V = (name: string) =>
  `https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/${name}.mp4`;

const EXT = [
  V('WhatCarCanYouGetForAGrand'),
  V('VolkswagenGTIReview'),
  V('SubaruOutbackOnStreetAndDirt'),
  V('WeAreGoingOnBullrun'),
  V('ForBiggerJoyrides'),
  V('ForBiggerEscapes'),
];
const INT = [
  V('VolkswagenGTIReview'),
  V('WhatCarCanYouGetForAGrand'),
  V('ForBiggerBlazes'),
  V('SubaruOutbackOnStreetAndDirt'),
  V('ForBiggerFun'),
  V('ForBiggerMeltdowns'),
];

async function upsertUser(opts: {
  email: string;
  fullName: string;
  phone: string;
  state: string;
  lga: string;
  tier: 'BASIC' | 'STARTER' | 'DEALER' | 'SHOWROOM';
  responseRate: number;
}) {
  const passwordHash = await bcrypt.hash(PASSWORD, 12);
  return prisma.user.upsert({
    where: { email: opts.email },
    update: {
      fullName: opts.fullName,
      state: opts.state,
      lga: opts.lga,
      tier: opts.tier,
      responseRate: opts.responseRate,
      proExpiresAt: opts.tier === 'BASIC' ? null : new Date(Date.now() + 30 * DAY),
    },
    create: {
      email: opts.email,
      fullName: opts.fullName,
      phone: opts.phone,
      state: opts.state,
      lga: opts.lga,
      tier: opts.tier,
      responseRate: opts.responseRate,
      passwordHash,
      proExpiresAt: opts.tier === 'BASIC' ? null : new Date(Date.now() + 30 * DAY),
    },
  });
}

async function main() {
  console.log('Seeding CarBank demo data...\n');

  const demo = await upsertUser({
    email: 'demo@carbank.ng',
    fullName: 'Demo Buyer',
    phone: '08100000001',
    state: 'Lagos',
    lga: 'Eti-Osa',
    tier: 'BASIC',
    responseRate: 0.9,
  });

  const proSeller = await upsertUser({
    email: 'dealer@carbank.ng',
    fullName: 'Lekki Auto Hub',
    phone: '08100000002',
    state: 'Lagos',
    lga: 'Eti-Osa',
    tier: 'DEALER',
    responseRate: 0.98,
  });

  const basicSeller = await upsertUser({
    email: 'seller@carbank.ng',
    fullName: 'Chidi Okeke',
    phone: '08100000003',
    state: 'FCT',
    lga: 'Municipal Area Council',
    tier: 'BASIC',
    responseRate: 0.72,
  });

  const listings = [
    {
      seller: proSeller,
      vin: 'JTDKB20U103210455',
      make: 'Toyota', model: 'Camry LE', year: 2018,
      mileageKm: 68000, previousOwners: 1,
      condition: 'FOREIGN_USED' as const,
      priceNaira: 18_500_000, state: 'Lagos', lga: 'Eti-Osa', area: 'Lekki Phase 1', customDutyPaid: true,
    },
    {
      seller: proSeller,
      vin: 'JTJBM7FX5F5098221',
      make: 'Lexus', model: 'RX 350', year: 2015,
      mileageKm: 96500, previousOwners: 2,
      condition: 'FOREIGN_USED' as const,
      priceNaira: 22_000_000, state: 'Lagos', lga: 'Ikeja', area: 'Ikeja GRA', customDutyPaid: true,
    },
    {
      seller: proSeller,
      vin: 'WDC0G4KB1KF612087',
      make: 'Mercedes-Benz', model: 'GLE 450', year: 2019,
      mileageKm: 41200, previousOwners: 1,
      condition: 'FOREIGN_USED' as const,
      priceNaira: 55_000_000, state: 'Rivers', lga: 'Port Harcourt', area: 'Old GRA', customDutyPaid: false,
    },
    {
      seller: basicSeller,
      vin: '1HGCV1F34LA077314',
      make: 'Honda', model: 'Accord Sport', year: 2020,
      mileageKm: 52300, previousOwners: 1,
      condition: 'FOREIGN_USED' as const,
      priceNaira: 28_000_000, state: 'FCT', lga: 'Municipal Area Council', area: 'Wuse 2', customDutyPaid: true,
    },
    {
      seller: basicSeller,
      vin: '5FNYF4H53EB044190',
      make: 'Honda', model: 'Pilot EX-L', year: 2014,
      mileageKm: 158000, previousOwners: 3,
      condition: 'NIGERIAN_USED' as const,
      priceNaira: 9_800_000, state: 'Oyo', lga: 'Ibadan North', area: 'Bodija', customDutyPaid: true,
    },
    {
      seller: demo,
      vin: '2T1BURHE8FC330912',
      make: 'Toyota', model: 'Corolla LE', year: 2016,
      mileageKm: 112400, previousOwners: 2,
      condition: 'NIGERIAN_USED' as const,
      priceNaira: 12_000_000, state: 'Lagos', lga: 'Eti-Osa', area: 'Ajah', customDutyPaid: true,
    },
  ];

  const created: { id: string; label: string; sellerId: string }[] = [];

  for (let i = 0; i < listings.length; i++) {
    const l = listings[i];
    const vinHash = hashVin(l.vin);
    const daysActive = l.seller.tier === 'BASIC' ? 14 : 30;

    const row = await prisma.carListing.upsert({
      where: { vinHash },
      update: {
        priceNaira: BigInt(l.priceNaira),
        isActive: true,
        lga: l.lga,
        area: l.area,
        expiresAt: new Date(Date.now() + daysActive * DAY),
      },
      create: {
        sellerId: l.seller.id,
        vinHash,
        vinRaw: l.vin,
        make: l.make,
        model: l.model,
        year: l.year,
        mileageKm: l.mileageKm,
        previousOwners: l.previousOwners,
        condition: l.condition,
        priceNaira: BigInt(l.priceNaira),
        state: l.state,
        lga: l.lga,
        area: l.area,
        customDutyPaid: l.customDutyPaid,
        exteriorVideoUrl: EXT[i % EXT.length],
        interiorVideoUrl: INT[i % INT.length],
        isActive: true,
        // Stagger creation times so the freshness term in the ranking
        // algorithm produces a visibly varied feed order.
        createdAt: new Date(Date.now() - i * 9 * 60 * 60 * 1000),
        expiresAt: new Date(Date.now() + daysActive * DAY),
      },
    });

    created.push({
      id: row.id,
      label: `${l.year} ${l.make} ${l.model}`,
      sellerId: l.seller.id,
    });
  }

  // Messages addressed TO the demo account, so its inbox isn't empty.
  const demoListing = created.find((c) => c.sellerId === demo.id)!;
  const existingMsgs = await prisma.messageDrop.count({
    where: { receiverId: demo.id },
  });

  if (existingMsgs === 0) {
    await prisma.messageDrop.createMany({
      data: [
        {
          listingId: demoListing.id,
          senderId: proSeller.id,
          receiverId: demo.id,
          content: 'Is this Corolla still available? I can inspect today in Lekki.',
          isRead: false,
        },
        {
          listingId: demoListing.id,
          senderId: basicSeller.id,
          receiverId: demo.id,
          content: 'What is your last price? Also has the AC been serviced recently?',
          isRead: false,
        },
        {
          listingId: demoListing.id,
          senderId: proSeller.id,
          receiverId: demo.id,
          content: 'Can we do a live video inspection this evening around 6pm?',
          isRead: true,
        },
      ],
    });
  }

  const activeCount = await prisma.carListing.count({ where: { isActive: true } });

  console.log('Accounts (password for all: ' + PASSWORD + ')');
  console.log('  demo@carbank.ng    Demo Buyer       BASIC   Lagos / Eti-Osa');
  console.log('  dealer@carbank.ng  Lekki Auto Hub   DEALER  Lagos / Eti-Osa');
  console.log('  seller@carbank.ng  Chidi Okeke      BASIC   FCT / Municipal\n');
  console.log('Listings seeded:');
  created.forEach((c) => console.log('  ' + c.label));
  console.log(`\nActive listings in DB: ${activeCount}`);
  console.log(`Inbox messages for demo account: ${await prisma.messageDrop.count({ where: { receiverId: demo.id } })}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
