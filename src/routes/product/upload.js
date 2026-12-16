import { Router } from 'express';
import cloudinary from '../../config/cloudinary.js';
import { HttpError } from '../../utils/validators.js';

const r = Router();
// শুধু nishat/catalog/... ও nishat/products/... ফোল্ডারে আপলোড চলবে
const FOLDER_RE = /^nishat\/(catalog|products)(\/[a-z0-9_-]+)+$/i;

// Secret ব্রাউজারে যায় না: signature নিয়ে ব্রাউজার সরাসরি Cloudinary তে আপলোড করে
r.post('/sign', (req, res) => {
  const folder = String(req.body?.folder || '');
  if (!FOLDER_RE.test(folder)) throw new HttpError(400, 'ফোল্ডার ঠিক নয়');
  const timestamp = Math.round(Date.now() / 1000);
  const signature = cloudinary.utils.api_sign_request({ folder, timestamp }, process.env.CLOUDINARY_API_SECRET);
  res.json({
    signature,
    timestamp,
    folder,
    apiKey: process.env.CLOUDINARY_API_KEY,
    cloudName: process.env.CLOUDINARY_CLOUD_NAME,
  });
});

export default r;
