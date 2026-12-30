import { Controller, Post, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import { memoryStorage } from 'multer';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { Auth } from '../auth/auth.guard.js';
import { ApiError } from '../common/errors.js';
import { config } from '../config.js';

/** Сайт будує srcset за цими ж суфіксами. */
const WIDTHS = [480, 960, 1600];
const MAX_BYTES = 300 * 1024;

@Controller('uploads')
export class UploadsController {
  @Post() @Auth('organizer') @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize: 10 * 1024 * 1024, files: 1 } }))
  async upload(@UploadedFile() file?: Express.Multer.File) {
    if (!file) throw new ApiError(400, 'bad_image');
    const id = randomUUID();
    try {
      const { format } = await sharp(file.buffer, { limitInputPixels: 50_000_000 }).metadata();
      if (!['jpeg', 'png', 'webp', 'heif'].includes(format ?? '')) throw new Error('format');
      await mkdir(config.uploadDir, { recursive: true });
      for (const width of WIDTHS) {
        // rotate() враховує EXIF, а саме перекодування прибирає метадані з геолокацією.
        const base = sharp(file.buffer, { limitInputPixels: 50_000_000 }).rotate().resize({ width, withoutEnlargement: true });
        let output = await base.clone().webp({ quality: 80 }).toBuffer();
        for (let quality = 70; output.length > MAX_BYTES && quality >= 30; quality -= 10) output = await base.clone().webp({ quality }).toBuffer();
        await writeFile(join(config.uploadDir, `${id}-${width}.webp`), output);
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code) throw error;
      throw new ApiError(400, 'bad_image');
    }
    return { url: `/uploads/${id}-1600.webp` };
  }
}
