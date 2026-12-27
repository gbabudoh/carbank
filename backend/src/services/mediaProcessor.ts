import crypto from 'crypto';
import { Client } from 'minio';

const minioClient = new Client({
  endPoint: new URL(process.env.S3_ENDPOINT!).hostname,
  port: parseInt(new URL(process.env.S3_ENDPOINT!).port) || (process.env.S3_USE_SSL === 'true' ? 443 : 80),
  useSSL: process.env.S3_USE_SSL === 'true',
  accessKey: process.env.S3_ACCESS_KEY!,
  secretKey: process.env.S3_SECRET_KEY!,
  region: process.env.S3_REGION || 'us-east-1',
  pathStyle: process.env.S3_FORCE_PATH_STYLE === 'true',
});

const bucket = process.env.S3_BUCKET!;

export async function ensureBucket() {
  const exists = await minioClient.bucketExists(bucket);
  if (!exists) {
    await minioClient.makeBucket(bucket, process.env.S3_REGION || 'us-east-1');
  }
  const policy = JSON.stringify({
    Version: '2012-10-17',
    Statement: [
      {
        Effect: 'Allow',
        Principal: { AWS: ['*'] },
        Action: ['s3:GetObject'],
        Resource: [`arn:aws:s3:::${bucket}/videos/*`],
      },
    ],
  });
  await minioClient.setBucketPolicy(bucket, policy);
}

export function generateUploadKey(userId: string, type: 'exterior' | 'interior'): string {
  const unique = crypto.randomUUID();
  return `videos/${userId}/${type}-${unique}.mp4`;
}

export async function getPresignedUploadUrl(key: string): Promise<string> {
  return minioClient.presignedPutObject(bucket, key, 60 * 15);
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
  const stream = await minioClient.getPartialObject(bucket, key, offset, length);
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks);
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
    const { size } = await minioClient.statObject(bucket, key);
    if (size > MAX_VIDEO_BYTES) return 'Each video must be 50 MB or smaller.';

    const seconds = await videoSeconds(key, size);
    if (seconds === null) return 'We could not read your video. Please upload an MP4 or MOV file.';
    // Same small allowance as the app: recordings rarely stop on the exact second
    if (seconds < MIN_VIDEO_SECONDS - 0.5 || seconds >= MAX_VIDEO_SECONDS + 1) {
      return `Each video must be ${MIN_VIDEO_SECONDS} to ${MAX_VIDEO_SECONDS} seconds long.`;
    }
    return null;
  } catch (err: any) {
    if (err?.code === 'NotFound' || err?.code === 'NoSuchKey') {
      return 'Your video did not finish uploading. Please upload it again.';
    }
    throw err;
  }
}

export async function getPresignedDownloadUrl(key: string): Promise<string> {
  return minioClient.presignedGetObject(bucket, key, 60 * 60);
}

export { minioClient, bucket };
