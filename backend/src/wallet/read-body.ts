import { PayloadTooLargeException } from '@nestjs/common';
import type { Request } from 'express';
import { M } from '../common/messages.js';

/**
 * So'rov tanasini xotiraga o'qiydi, lekin `max` baytdan oshsa to'xtaydi.
 * (Kichik fayllar uchun: chek rasmi, muqova. Video uchun oqim bilan diskka yoziladi.)
 */
export async function readLimitedBody(req: Request, max: number): Promise<Buffer> {
  const declared = Number(req.headers['content-length']);
  if (Number.isFinite(declared) && declared > max) throw new PayloadTooLargeException(M.faylHajmiChegaradanOshdi);

  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const buf = chunk as Buffer;
    size += buf.length;
    if (size > max) throw new PayloadTooLargeException(M.faylHajmiChegaradanOshdi);
    chunks.push(buf);
  }
  return Buffer.concat(chunks);
}
