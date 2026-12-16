import { v2 as cloudinary } from 'cloudinary';

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
  secure: true,
});

// ছবি মুছতে না পারলে মূল কাজ আটকাবে না
export async function destroyImage(publicId) {
  if (!publicId) return;
  try {
    await cloudinary.uploader.destroy(publicId, { invalidate: true });
  } catch (e) {
    console.error('Cloudinary delete failed:', publicId, e.message);
  }
}

export default cloudinary;

// product মুছলে তার ফোল্ডারের সব ছবি মোছে (best effort)
export async function destroyFolder(prefix) {
  try {
    await cloudinary.api.delete_resources_by_prefix(`${prefix}/`);
  } catch (e) {
    console.error('Cloudinary folder resources delete failed:', prefix, e.message);
  }
  try {
    await cloudinary.api.delete_folder(prefix);
  } catch { /* সাবফোল্ডার থাকলে বা অন্য মোডে হলে উপেক্ষা */ }
}
