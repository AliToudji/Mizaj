import { randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, stat, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Database } from '../db.js';
import { withTransaction } from '../db.js';
import { ApiError } from '../errors.js';
import { mapImage } from '../mappers.js';

const MAX_IMAGES_PER_BUSINESS = 12;

const MIME_EXTENSIONS = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
} as const;

type SupportedMime = keyof typeof MIME_EXTENSIONS;

const EXTENSION_CONTENT_TYPES: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};

const SAFE_FILENAME = /^[a-z0-9][a-z0-9-]*\.(?:jpg|jpeg|png|webp)$/i;

function badImage(message: string): ApiError {
  return new ApiError(400, 'invalid_image', message);
}

function parseDataUrl(dataUrl: string): { mime: SupportedMime; bytes: Buffer } {
  if (typeof dataUrl !== 'string' || dataUrl.length === 0) {
    throw badImage('أرفق صورة صالحة.');
  }

  const match = /^data:(image\/(?:jpeg|png|webp));base64,([a-z0-9+/=\s]+)$/i.exec(dataUrl.trim());
  if (!match) {
    throw badImage('الصيغة المدعومة هي JPG أو PNG أو WebP.');
  }

  const mime = match[1].toLowerCase() as SupportedMime;
  const bytes = Buffer.from(match[2], 'base64');
  if (bytes.length === 0) {
    throw badImage('الملف فارغ أو تالف.');
  }

  return { mime, bytes };
}

/** Verify the decoded bytes really are the declared image type. */
function detectMime(bytes: Buffer): SupportedMime | null {
  if (bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    bytes.length > 8 &&
    bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) {
    return 'image/png';
  }
  if (
    bytes.length > 12 &&
    bytes.toString('ascii', 0, 4) === 'RIFF' &&
    bytes.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

function readJpegSize(bytes: Buffer): { width: number; height: number } | null {
  let offset = 2;
  while (offset + 9 < bytes.length) {
    if (bytes[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    const marker = bytes[offset + 1];
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      offset += 2;
      continue;
    }
    if (marker === 0xda) break;
    const length = bytes.readUInt16BE(offset + 2);
    if (length < 2) break;
    if (
      marker >= 0xc0 &&
      marker <= 0xcf &&
      marker !== 0xc4 &&
      marker !== 0xc8 &&
      marker !== 0xcc
    ) {
      return {
        height: bytes.readUInt16BE(offset + 5),
        width: bytes.readUInt16BE(offset + 7),
      };
    }
    offset += 2 + length;
  }
  return null;
}

function readWebpSize(bytes: Buffer): { width: number; height: number } | null {
  const chunk = bytes.toString('ascii', 12, 16);
  if (chunk === 'VP8X' && bytes.length >= 30) {
    return {
      width: 1 + bytes.readUIntLE(24, 3),
      height: 1 + bytes.readUIntLE(27, 3),
    };
  }
  if (chunk === 'VP8 ' && bytes.length >= 30) {
    return {
      width: bytes.readUInt16LE(26) & 0x3fff,
      height: bytes.readUInt16LE(28) & 0x3fff,
    };
  }
  if (chunk === 'VP8L' && bytes.length >= 25 && bytes[20] === 0x2f) {
    const bits = bytes.readUInt32LE(21);
    return {
      width: (bits & 0x3fff) + 1,
      height: ((bits >> 14) & 0x3fff) + 1,
    };
  }
  return null;
}

function imageSize(
  mime: SupportedMime,
  bytes: Buffer,
): { width: number | null; height: number | null } {
  let size: { width: number; height: number } | null = null;
  if (mime === 'image/png') {
    if (bytes.length < 24) return { width: null, height: null };
    size = { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
  } else if (mime === 'image/jpeg') {
    size = readJpegSize(bytes);
  } else {
    size = readWebpSize(bytes);
  }

  if (!size || size.width <= 0 || size.height <= 0) {
    return { width: null, height: null };
  }
  return size;
}

async function assertCanManage(db: Database, businessId: string, userId: string) {
  const result = await db.query(
    `select b.id, b.owner_id, u.role
     from businesses b
     left join users u on u.id = $2
     where b.id = $1`,
    [businessId, userId],
  );
  const row = result.rows[0];
  if (!row) {
    throw new ApiError(404, 'business_not_found', 'النشاط غير موجود.');
  }
  if (row.owner_id !== userId && row.role !== 'admin') {
    throw new ApiError(403, 'forbidden', 'يمكنك إدارة صور نشاطك فقط.');
  }
  return row as { id: string; owner_id: string | null; role: string | null };
}

function uploadFilePath(uploadDir: string, filename: string): string {
  return path.join(uploadDir, filename);
}

export async function addBusinessImage(
  db: Database,
  options: {
    businessId: string;
    userId: string;
    dataUrl: string;
    caption?: string | null;
    uploadDir: string;
    maxBytes: number;
  },
) {
  await assertCanManage(db, options.businessId, options.userId);

  const { mime, bytes } = parseDataUrl(options.dataUrl);
  if (bytes.length > options.maxBytes) {
    const limitMb = Math.max(1, Math.round(options.maxBytes / (1024 * 1024)));
    throw badImage(`حجم الصورة أكبر من ${limitMb} ميغابايت بعد الضغط.`);
  }
  if (detectMime(bytes) !== mime) {
    throw badImage('محتوى الملف لا يطابق صيغة الصورة.');
  }

  const countResult = await db.query(
    `select count(*)::int as count,
            coalesce(bool_or(is_cover), false) as has_cover,
            coalesce(max(sort_order), -1)::int as max_sort
     from business_images
     where business_id = $1`,
    [options.businessId],
  );
  const counts = countResult.rows[0] as {
    count: number;
    has_cover: boolean;
    max_sort: number;
  };
  if (Number(counts.count) >= MAX_IMAGES_PER_BUSINESS) {
    throw new ApiError(400, 'image_limit', 'وصل النشاط إلى الحد الأقصى للصور.');
  }

  const extension = MIME_EXTENSIONS[mime];
  const filename = `${randomUUID()}.${extension}`;
  const uploadDir = path.resolve(options.uploadDir);
  const size = imageSize(mime, bytes);

  await mkdir(uploadDir, { recursive: true });
  await writeFile(uploadFilePath(uploadDir, filename), bytes, { mode: 0o640 });

  const isCover = !counts.has_cover;
  const url = `/uploads/${filename}`;

  try {
    const result = await db.query(
      `insert into business_images (
         business_id, url, source, license, attribution, caption, match_type,
         uploaded_by, width, height, is_cover, sort_order
       ) values ($1, $2, 'upload', null, null, $3, 'upload', $4, $5, $6, $7, $8)
       returning *`,
      [
        options.businessId,
        url,
        options.caption?.trim() || null,
        options.userId,
        size.width,
        size.height,
        isCover,
        Number(counts.max_sort) + 1,
      ],
    );
    return mapImage(result.rows[0]);
  } catch (error) {
    await unlink(uploadFilePath(uploadDir, filename)).catch(() => undefined);
    throw error;
  }
}

export async function deleteBusinessImage(
  db: Database,
  options: { imageId: string; userId: string; uploadDir: string },
) {
  const result = await db.query(
    `select bi.id, bi.url, bi.source, bi.is_cover, b.owner_id, b.id as business_id, u.role
     from business_images bi
     join businesses b on b.id = bi.business_id
     left join users u on u.id = $2
     where bi.id = $1`,
    [options.imageId, options.userId],
  );
  const row = result.rows[0];
  if (!row) {
    throw new ApiError(404, 'image_not_found', 'الصورة غير موجودة.');
  }
  if (row.owner_id !== options.userId && row.role !== 'admin') {
    throw new ApiError(403, 'forbidden', 'يمكنك إدارة صور نشاطك فقط.');
  }

  const nextCoverId = await withTransaction(db, async (client) => {
    await client.query(`delete from business_images where id = $1`, [options.imageId]);
    if (!row.is_cover) return null;
    const next = await client.query(
      `update business_images
       set is_cover = true
       where id = (
         select id from business_images
         where business_id = $1
         order by sort_order asc, created_at asc
         limit 1
       )
       returning id`,
      [row.business_id],
    );
    return (next.rows[0]?.id as string | undefined) ?? null;
  });

  if (row.source === 'upload') {
    const filename = path.basename(String(row.url));
    if (SAFE_FILENAME.test(filename)) {
      await unlink(
        uploadFilePath(path.resolve(options.uploadDir), filename),
      ).catch(() => undefined);
    }
  }

  return { deleted: true, coverImageId: nextCoverId };
}

export async function setBusinessCoverImage(
  db: Database,
  options: { businessId: string; imageId: string; userId: string },
) {
  await assertCanManage(db, options.businessId, options.userId);

  return withTransaction(db, async (client) => {
    const image = await client.query(
      `select * from business_images where id = $1 and business_id = $2`,
      [options.imageId, options.businessId],
    );
    if (!image.rows[0]) {
      throw new ApiError(404, 'image_not_found', 'الصورة غير موجودة.');
    }

    await client.query(
      `update business_images set is_cover = false where business_id = $1 and is_cover = true`,
      [options.businessId],
    );
    const updated = await client.query(
      `update business_images set is_cover = true where id = $1 returning *`,
      [options.imageId],
    );
    return mapImage(updated.rows[0]);
  });
}

export async function statUploadedFile(uploadDir: string, filename: string) {
  if (!SAFE_FILENAME.test(filename)) return null;
  const extension = filename.split('.').pop()?.toLowerCase() ?? '';
  const contentType = EXTENSION_CONTENT_TYPES[extension];
  if (!contentType) return null;

  const filePath = uploadFilePath(path.resolve(uploadDir), filename);
  try {
    const info = await stat(filePath);
    if (!info.isFile()) return null;
    return {
      stream: () => createReadStream(filePath),
      size: info.size,
      contentType,
    };
  } catch {
    return null;
  }
}
