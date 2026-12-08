const { cloudinary, isConfigured } = require('../config/cloudinary');
const { saveLocalFallback } = require('../middlewares/upload');

const uploadFile = async (file, folder = 'doctor_adda/documents') => {
  if (!file) return null;

  if (!isConfigured) {
    return saveLocalFallback(file, folder.replace(/\//g, '_'));
  }

  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder,
        resource_type: 'auto',
      },
      (err, result) => {
        if (err) return reject(err);
        return resolve({
          url: result.secure_url,
          publicId: result.public_id,
        });
      }
    );
    stream.end(file.buffer);
  });
};

module.exports = { uploadFile };
