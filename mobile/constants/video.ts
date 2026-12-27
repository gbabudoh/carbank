/** One frame shape everywhere. Cars are wide, so the whole car fits. */
export const VIDEO_ASPECT = 16 / 9;

// Upload limits. The server enforces the same ones, so keep them in step
// with backend/src/services/mediaProcessor.ts
export const VIDEO_MIN_SECONDS = 15;
export const VIDEO_MAX_SECONDS = 45;
export const VIDEO_MAX_MB = 50;
