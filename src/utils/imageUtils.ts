export interface PreparedFilePayload {
  previewUrl: string;
  base64Data: string;
  mimeType: string;
}

const MAX_IMAGE_DIMENSION = 1600;
const JPEG_QUALITY = 0.88;

export async function prepareDocumentFile(file: File): Promise<PreparedFilePayload> {
  if (file.type === 'application/pdf') {
    const dataUrl = await readFileAsDataURL(file);
    const base64Data = extractBase64(dataUrl);
    return {
      previewUrl: '',
      base64Data,
      mimeType: 'application/pdf',
    };
  }

  if (!file.type.startsWith('image/')) {
    throw new Error('Unsupported file format. Please upload a JPG, PNG, WebP image or PDF.');
  }

  const rawDataUrl = await readFileAsDataURL(file);
  const resizedDataUrl = await resizeImageDataUrl(rawDataUrl, MAX_IMAGE_DIMENSION, JPEG_QUALITY);
  return {
    previewUrl: resizedDataUrl,
    base64Data: extractBase64(resizedDataUrl),
    mimeType: 'image/jpeg',
  };
}

export function extractBase64(dataUrl: string): string {
  const commaIdx = dataUrl.indexOf(',');
  return commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
}

function readFileAsDataURL(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read the selected file.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read the selected file.'));
    reader.readAsDataURL(file);
  });
}

function resizeImageDataUrl(
  dataUrl: string,
  maxDimension: number,
  quality: number
): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const { naturalWidth: w, naturalHeight: h } = img;
      const scale = Math.min(1, maxDimension / Math.max(w, h));
      const targetW = Math.max(1, Math.round(w * scale));
      const targetH = Math.max(1, Math.round(h * scale));

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(dataUrl);
        return;
      }

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, targetW, targetH);
      ctx.drawImage(img, 0, 0, targetW, targetH);
      resolve(canvas.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => reject(new Error('Could not decode image file.'));
    img.src = dataUrl;
  });
}
