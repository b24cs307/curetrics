export const env = {
  port: Number(process.env.PORT || 4000),
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd: process.env.NODE_ENV === 'production',
  isVercel: process.env.VERCEL === '1',
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  jwtSecret: process.env.JWT_SECRET || '',
  uploadDir: process.env.UPLOAD_DIR || 'uploads',
  blobToken: process.env.BLOB_READ_WRITE_TOKEN || '',
  razorpayKeyId: process.env.RAZORPAY_KEY_ID || '',
  razorpayKeySecret: process.env.RAZORPAY_KEY_SECRET || '',
  razorpayWebhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET || '',
  googleMapsApiKey: process.env.GOOGLE_MAPS_API_KEY || process.env.VITE_GOOGLE_MAPS_API_KEY || '',
  smtpHost: process.env.SMTP_HOST || '',
  smtpPort: Number(process.env.SMTP_PORT || 587),
  smtpSecure: process.env.SMTP_SECURE === 'true',
  smtpUser: process.env.SMTP_USER || '',
  smtpPassword: process.env.SMTP_PASSWORD || '',
  smtpFrom: process.env.SMTP_FROM || '',
  careersEmailTo: process.env.CAREERS_EMAIL_TO || '',
  smsProvider: process.env.SMS_PROVIDER || '',
  smsApiKey: process.env.SMS_API_KEY || '',
  firebaseProjectId: process.env.FIREBASE_PROJECT_ID || '',
};

if (env.jwtSecret.length < 32 && env.isProd) {
  throw new Error('JWT_SECRET must contain at least 32 characters in production.');
}

export const effectiveJwtSecret = env.jwtSecret || 'dev-only-secret-curetrics-local-key';

export function getIntegrationStatus() {
  return {
    googleMaps: Boolean(env.googleMapsApiKey),
    razorpay: Boolean(env.razorpayKeyId && env.razorpayKeySecret),
    razorpayWebhook: Boolean(env.razorpayWebhookSecret),
    smtp: Boolean(env.smtpHost && env.smtpUser && env.smtpPassword && env.smtpFrom),
    smsOtp: Boolean(env.smsProvider && env.smsApiKey),
    firebasePush: Boolean(env.firebaseProjectId),
    cloudStorage: Boolean(env.blobToken || (process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY)),
  };
}
