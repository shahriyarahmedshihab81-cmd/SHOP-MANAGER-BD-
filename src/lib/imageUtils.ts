export function compressImageFile(
  file: File,
  maxDim = 800,
  maxBytes = 180000
): Promise<string> {
  return new Promise((resolve, reject) => {
    const looksLikeImage =
      file.type.startsWith('image/') ||
      /\.(jpe?g|png|webp|gif|bmp|avif|heic|heif)$/i.test(file.name);

    if (!looksLikeImage) {
      reject(new Error('শুধুমাত্র ছবির ফাইল (JPG, PNG, WEBP) নির্বাচন করুন।'));
      return;
    }

    if (file.size > 20 * 1024 * 1024) {
      reject(new Error('ছবির ফাইল ২০ এমবি-এর কম হতে হবে।'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('ছবিটি পড়া যায়নি, অন্য ছবি চেষ্টা করুন।'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('ছবির ফরম্যাট সাপোর্ট করছে না, JPG বা PNG দিন।'));
      img.onload = () => {
        const longestSide = Math.max(img.width, img.height) || 1;
        let currentDim = Math.min(maxDim, longestSide);

        const tryEncode = (dim: number): string | null => {
          const ratio = Math.min(1, dim / longestSide);
          const w = Math.max(32, Math.round(img.width * ratio));
          const h = Math.max(32, Math.round(img.height * ratio));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) return null;

          ctx.clearRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);

          // Keep PNG for crisp transparency if small enough
          if (file.type === 'image/png') {
            const pngUrl = canvas.toDataURL('image/png');
            if (pngUrl.length <= maxBytes) return pngUrl;
          }

          const webpHi = canvas.toDataURL('image/webp', 0.86);
          if (webpHi.length <= maxBytes && webpHi.startsWith('data:image/webp')) return webpHi;

          const jpegHi = canvas.toDataURL('image/jpeg', 0.84);
          if (jpegHi.length <= maxBytes) return jpegHi;

          const webpMid = canvas.toDataURL('image/webp', 0.72);
          if (webpMid.length <= maxBytes && webpMid.startsWith('data:image/webp')) return webpMid;

          const jpegMid = canvas.toDataURL('image/jpeg', 0.68);
          if (jpegMid.length <= maxBytes) return jpegMid;

          return null;
        };

        let result = tryEncode(currentDim);
        if (!result && currentDim > 560) {
          result = tryEncode(560);
        }
        if (!result && currentDim > 400) {
          result = tryEncode(400);
        }

        if (!result) {
          reject(new Error('ছবির সাইজ অনেক বড়, অনুগ্রহ করে একটু ছোট ছবি দিন।'));
          return;
        }
        resolve(result);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
