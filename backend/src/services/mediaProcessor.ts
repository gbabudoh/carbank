import crypto from 'crypto';
import {
  CreateBucketCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  PutBucketPolicyCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

const storage = new S3Client({
  endpoint: process.env.S3_ENDPOINT!,
  region: process.env.S3_REGION || 'us-east-1',
  credentials: {
    accessKeyId: process.env.S3_ACCESS_KEY!,
    secretAccessKey: process.env.S3_SECRET_KEY!,
  },
  forcePathStyle: process.env.S3_FORCE_PATH_STYLE === 'true',
  // Otherwise upload links demand a checksum that the app does not send
  requestChecksumCalculation: 'WHEN_REQUIRED',
  responseChecksumValidation: 'WHEN_REQUIRED',
});

const bucket = process.env.S3_BUCKET!;

const isMissing = (err: any) => err?.$metadata?.httpStatusCode === 404;

export async function ensureBucket() {
  try {
    await storage.send(new HeadBucketCommand({ Bucket: bucket }));
  } catch (err) {
    if (!isMissing(err)) throw err;
    await storage.send(new CreateBucketCommand({ Bucket: bucket }));
  }
  const policy = JSON.stringify({
    Version: '2012-10-17',
    Statement: [
      {
        Effect: 'Allow',
        Principal: { AWS: ['*'] },
        Action: ['s3:GetObject'],
        Resource: ['videos', 'avatars'].map((folder) => `arn:aws:s3:::${bucket}/${folder}/*`),
      },
    ],
  });
  await storage.send(new PutBucketPolicyCommand({ Bucket: bucket, Policy: policy }));
}

export function generateUploadKey(userId: string, type: 'exterior' | 'interior'): string {
  const unique = crypto.randomUUID();
  return `videos/${userId}/${type}-${unique}.mp4`;
}

export async function savePicture(key: string, jpeg: Buffer): Promise<string> {
  await storage.send(new PutObjectCommand({
    Bucket: bucket,
    Key: key,
    Body: jpeg,
    ContentType: 'image/jpeg',
    // Every picture has its own address, so phones may keep it
    CacheControl: 'public, max-age=31536000, immutable',
  }));
  return getPublicUrl(key);
}

export async function deleteStored(publicUrl: string): Promise<void> {
  const base = getPublicUrl('');
  if (!publicUrl.startsWith(base)) return;
  await storage.send(new DeleteObjectCommand({ Bucket: bucket, Key: publicUrl.slice(base.length) }));
}

export async function getPresignedUploadUrl(key: string): Promise<string> {
  return getSignedUrl(storage, new PutObjectCommand({ Bucket: bucket, Key: key }), { expiresIn: 60 * 15 });
}

export function getPublicUrl(key: string): string {
  const endpoint = process.env.S3_ENDPOINT!;
  if (process.env.S3_FORCE_PATH_STYLE === 'true') {
    return `${endpoint}/${bucket}/${key}`;
  }
  const url = new URL(endpoint);
  return `${url.protocol}//${bucket}.${url.host}/${key}`;
}

// Keep in step with mobile/constants/video.ts
export const MAX_VIDEO_BYTES = 50 * 1024 * 1024;
export const MIN_VIDEO_SECONDS = 15;
export const MAX_VIDEO_SECONDS = 45;

async function readBytes(key: string, offset: number, length: number): Promise<Buffer> {
  const { Body } = await storage.send(
    new GetObjectCommand({ Bucket: bucket, Key: key, Range: `bytes=${offset}-${offset + length - 1}` })
  );
  return Buffer.from(await Body!.transformToByteArray());
}

/**
 * Length of a stored MP4 or MOV in seconds, or null if it is not one.
 *
 * These files are a list of boxes, each starting with its size and name.
 * Only the box headers and the start of `moov` are fetched, so the video
 * itself is never downloaded.
 */
async function videoSeconds(key: string, fileSize: number): Promise<number | null> {
  let offset = 0;
  for (let i = 0; i < 32 && offset + 16 <= fileSize; i++) {
    const head = await readBytes(key, offset, 16);
    if (head.length < 16) return null;
    const name = head.toString('latin1', 4, 8);
    // The first box must say this is a video container (older MOVs omit ftyp)
    if (i === 0 && !['ftyp', 'moov', 'mdat', 'wide', 'free', 'skip'].includes(name)) return null;

    const size32 = head.readUInt32BE(0);
    const size = size32 === 1 ? Number(head.readBigUInt64BE(8)) : size32 || fileSize - offset;
    if (size < 8) return null;

    if (name === 'moov') {
      const moov = await readBytes(key, offset, Math.min(size, 4096, fileSize - offset));
      const at = moov.indexOf('mvhd');
      if (at < 0 || at + 36 > moov.length) return null;
      const long = moov[at + 4] === 1;
      const timescale = moov.readUInt32BE(at + (long ? 24 : 16));
      const duration = long ? Number(moov.readBigUInt64BE(at + 28)) : moov.readUInt32BE(at + 20);
      return timescale > 0 && duration > 0 ? duration / timescale : null;
    }
    offset += size;
  }
  return null;
}

/**
 * Upload links cannot limit what is sent, so the stored file's size and
 * length are checked before a listing may use it. Returns what is wrong, or null if the video is fine.
 */
export async function uploadedVideoProblem(videoUrl: string, userId: string): Promise<string | null> {
  const ownFolder = getPublicUrl(`videos/${userId}/`);
  if (!videoUrl.startsWith(ownFolder)) return 'Please upload your video through CarBank.';

  try {
    const key = videoUrl.slice(getPublicUrl('').length);
    const { ContentLength: size = 0 } = await storage.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
    if (size > MAX_VIDEO_BYTES) return 'Each video must be 50 MB or smaller.';

    const seconds = await videoSeconds(key, size);
    if (seconds === null) return 'We could not read your video. Please upload an MP4 or MOV file.';
    // Same small allowance as the app: recordings rarely stop on the exact second
    if (seconds < MIN_VIDEO_SECONDS - 0.5 || seconds >= MAX_VIDEO_SECONDS + 1) {
      return `Each video must be ${MIN_VIDEO_SECONDS} to ${MAX_VIDEO_SECONDS} seconds long.`;
    }
    return null;
  } catch (err: any) {
    if (isMissing(err)) {
      return 'Your video did not finish uploading. Please upload it again.';
    }
    throw err;
  }
}
