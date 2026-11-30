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

export async function getPresignedDownloadUrl(key: string): Promise<string> {
  return minioClient.presignedGetObject(bucket, key, 60 * 60);
}

export { minioClient, bucket };
