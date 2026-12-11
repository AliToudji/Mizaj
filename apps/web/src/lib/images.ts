const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_SOURCE_BYTES = 20 * 1024 * 1024;

export interface PreparedImage {
  dataUrl: string;
  width: number;
  height: number;
  originalName: string;
}

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('تعذّر قراءة الصورة. جرّب صورة أخرى.'));
    };
    image.src = objectUrl;
  });
}

/**
 * Downscale and re-encode a photo in the browser before upload. This keeps
 * mobile uploads fast and avoids shipping a native image library on the API.
 */
export async function prepareImage(
  file: File,
  options: { maxDimension?: number; quality?: number } = {},
): Promise<PreparedImage> {
  if (!ACCEPTED_TYPES.includes(file.type)) {
    throw new Error('اختر صورة JPG أو PNG أو WebP.');
  }
  if (file.size > MAX_SOURCE_BYTES) {
    throw new Error('حجم الصورة الأصلي أكبر من 20 ميغابايت.');
  }

  const image = await loadImage(file);
  const maxDimension = options.maxDimension ?? 1500;
  const scale = Math.min(1, maxDimension / Math.max(image.width, image.height));
  const width = Math.max(1, Math.round(image.width * scale));
  const height = Math.max(1, Math.round(image.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) {
    throw new Error('تعذّر تجهيز الصورة على هذا الجهاز.');
  }

  // White background keeps transparent PNGs readable after JPEG encoding.
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, width, height);
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, 0, 0, width, height);

  const dataUrl = canvas.toDataURL('image/jpeg', options.quality ?? 0.82);
  if (!dataUrl.startsWith('data:image/jpeg;base64,')) {
    throw new Error('تعذّر ضغط الصورة.');
  }

  return {
    dataUrl,
    width,
    height,
    originalName: file.name,
  };
}
