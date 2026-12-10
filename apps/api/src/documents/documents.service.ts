import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
  StreamableFile,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { DocumentDto, DocumentType } from '@school/types';
import { AuditService } from '../audit/audit.service.js';
import type { AppRequest, SchoolContext } from '../common/request-context.js';
import { FILE_STORAGE, type FileStorage } from '../storage/file-storage.js';
import { DOCUMENT_SELECT, toDocumentDto } from './document-dto.js';
import {
  attachmentHeader,
  cleanFileName,
  detectContentType,
} from './file-check.js';

/** What multer hands over for one uploaded file (memory storage). */
export interface UploadedFileData {
  originalname: string;
  size: number;
  buffer: Buffer;
}

export type DocumentOwner = { applicationId: string } | { studentId: string };

@Injectable()
export class DocumentsService {
  constructor(
    @Inject(FILE_STORAGE) private readonly storage: FileStorage,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  /** Stores the file, then its row; a failed row insert removes the file. */
  async upload(
    ctx: SchoolContext,
    request: AppRequest,
    owner: DocumentOwner,
    type: DocumentType,
    file: UploadedFileData | undefined,
  ): Promise<DocumentDto> {
    if (!file || file.size === 0) {
      throw new BadRequestException('Attach a file');
    }
    const contentType = detectContentType(file.buffer);
    if (!contentType) {
      throw new BadRequestException('Upload a PDF, JPEG or PNG file');
    }
    const key = `schools/${ctx.school.id}/${randomUUID()}`;
    await this.storage.put(key, file.buffer, contentType);
    try {
      const row = await ctx.db.document.create({
        data: {
          schoolId: ctx.school.id,
          ...owner,
          type,
          fileName: cleanFileName(file.originalname),
          contentType,
          sizeBytes: file.size,
          storageKey: key,
          uploadedById: ctx.userId,
        },
        select: DOCUMENT_SELECT,
      });
      await this.audit.record(ctx.db, request, {
        action: 'document.uploaded',
        entityType: 'document',
        entityId: row.id,
        after: { ...owner, type, fileName: row.fileName, sizeBytes: file.size },
      });
      return toDocumentDto(row);
    } catch (e) {
      await this.storage.delete(key).catch(() => undefined);
      throw e;
    }
  }

  async download(
    ctx: SchoolContext,
    owner: DocumentOwner,
    documentId: string,
  ): Promise<StreamableFile> {
    const doc = await ctx.db.document.findFirst({
      where: { id: documentId, ...owner },
    });
    if (!doc) throw new NotFoundException('No such document');
    const body = await this.storage.get(doc.storageKey);
    return new StreamableFile(body, {
      type: doc.contentType,
      length: body.length,
      disposition: attachmentHeader(doc.fileName),
    });
  }

  async verify(
    ctx: SchoolContext,
    request: AppRequest,
    owner: DocumentOwner,
    documentId: string,
  ): Promise<DocumentDto> {
    const doc = await ctx.db.document.findFirst({
      where: { id: documentId, ...owner },
    });
    if (!doc) throw new NotFoundException('No such document');
    const row = await ctx.db.document.update({
      where: { id: documentId },
      data: { verifiedAt: new Date(), verifiedById: ctx.userId },
      select: DOCUMENT_SELECT,
    });
    await this.audit.record(ctx.db, request, {
      action: 'document.verified',
      entityType: 'document',
      entityId: documentId,
    });
    return toDocumentDto(row);
  }

  /** Only documents not yet part of a student record can be removed. */
  async remove(
    ctx: SchoolContext,
    request: AppRequest,
    applicationId: string,
    documentId: string,
  ): Promise<void> {
    const doc = await ctx.db.document.findFirst({
      where: { id: documentId, applicationId, studentId: null },
    });
    if (!doc) throw new NotFoundException('No such document');
    await ctx.db.document.deleteMany({ where: { id: documentId } });
    await this.storage.delete(doc.storageKey);
    await this.audit.record(ctx.db, request, {
      action: 'document.deleted',
      entityType: 'document',
      entityId: documentId,
      before: { applicationId, type: doc.type, fileName: doc.fileName },
    });
  }
}
