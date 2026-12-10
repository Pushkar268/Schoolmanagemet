import {
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  NotFoundException,
  Param,
  Post,
  Req,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { DOCUMENT_MAX_BYTES, type DocumentDto } from '@school/types';
import { documentUploadSchema } from '@school/validation';
import { applicationTransition } from '../admissions/application-state.js';
import { CurrentSchool, SchoolRoute } from '../common/decorators.js';
import { parseId, parseInput } from '../common/http.js';
import type { AppRequest, SchoolContext } from '../common/request-context.js';
import { studentScopeWhere } from '../common/scope.js';
import {
  DocumentsService,
  type UploadedFileData,
} from './documents.service.js';

const upload = FileInterceptor('file', {
  limits: { fileSize: DOCUMENT_MAX_BYTES, files: 1, fields: 5 },
});

/** Documents attached to an application, before admission. */
@Controller('school/admissions/applications/:applicationId/documents')
export class ApplicationDocumentsController {
  constructor(
    @Inject(DocumentsService) private readonly documents: DocumentsService,
  ) {}

  @Post()
  @SchoolRoute('admissions.manage', 'admissions')
  @UseInterceptors(upload)
  async upload(
    @CurrentSchool() ctx: SchoolContext,
    @Req() request: AppRequest,
    @Param('applicationId') rawId: string,
    @Body() body: unknown,
    @UploadedFile() file: UploadedFileData | undefined,
  ): Promise<DocumentDto> {
    const applicationId = parseId(rawId);
    const { type } = parseInput(documentUploadSchema, body);
    const application = await ctx.db.application.findFirst({
      where: { id: applicationId },
      select: { status: true },
    });
    if (!application) throw new NotFoundException('No such application');
    if (!applicationTransition(application.status, 'attach_document')) {
      throw new ConflictException(
        'Add documents to the student record instead',
      );
    }
    return this.documents.upload(ctx, request, { applicationId }, type, file);
  }

  @Get(':documentId/file')
  @SchoolRoute('admissions.read', 'admissions')
  download(
    @CurrentSchool() ctx: SchoolContext,
    @Param('applicationId') rawId: string,
    @Param('documentId') rawDocumentId: string,
  ): Promise<StreamableFile> {
    return this.documents.download(
      ctx,
      { applicationId: parseId(rawId) },
      parseId(rawDocumentId),
    );
  }

  @Post(':documentId/verify')
  @SchoolRoute('admissions.manage', 'admissions')
  verify(
    @CurrentSchool() ctx: SchoolContext,
    @Req() request: AppRequest,
    @Param('applicationId') rawId: string,
    @Param('documentId') rawDocumentId: string,
  ): Promise<DocumentDto> {
    return this.documents.verify(
      ctx,
      request,
      { applicationId: parseId(rawId) },
      parseId(rawDocumentId),
    );
  }

  @Delete(':documentId')
  @HttpCode(204)
  @SchoolRoute('admissions.manage', 'admissions')
  async remove(
    @CurrentSchool() ctx: SchoolContext,
    @Req() request: AppRequest,
    @Param('applicationId') rawId: string,
    @Param('documentId') rawDocumentId: string,
  ): Promise<void> {
    await this.documents.remove(
      ctx,
      request,
      parseId(rawId),
      parseId(rawDocumentId),
    );
  }
}

/** Documents in a student's record. */
@Controller('school/students/:studentId/documents')
export class StudentDocumentsController {
  constructor(
    @Inject(DocumentsService) private readonly documents: DocumentsService,
  ) {}

  @Post()
  @SchoolRoute('students.manage', 'students')
  @UseInterceptors(upload)
  async upload(
    @CurrentSchool() ctx: SchoolContext,
    @Req() request: AppRequest,
    @Param('studentId') rawId: string,
    @Body() body: unknown,
    @UploadedFile() file: UploadedFileData | undefined,
  ): Promise<DocumentDto> {
    const studentId = await this.student(ctx, rawId, 'students.manage');
    const { type } = parseInput(documentUploadSchema, body);
    return this.documents.upload(ctx, request, { studentId }, type, file);
  }

  @Get(':documentId/file')
  @SchoolRoute('students.read', 'students')
  async download(
    @CurrentSchool() ctx: SchoolContext,
    @Param('studentId') rawId: string,
    @Param('documentId') rawDocumentId: string,
  ): Promise<StreamableFile> {
    const studentId = await this.student(ctx, rawId, 'students.read');
    return this.documents.download(ctx, { studentId }, parseId(rawDocumentId));
  }

  @Post(':documentId/verify')
  @SchoolRoute('students.manage', 'students')
  async verify(
    @CurrentSchool() ctx: SchoolContext,
    @Req() request: AppRequest,
    @Param('studentId') rawId: string,
    @Param('documentId') rawDocumentId: string,
  ): Promise<DocumentDto> {
    const studentId = await this.student(ctx, rawId, 'students.manage');
    return this.documents.verify(
      ctx,
      request,
      { studentId },
      parseId(rawDocumentId),
    );
  }

  /** The student, within the person's scope (teachers: their sections). */
  private async student(
    ctx: SchoolContext,
    rawId: string,
    permission: 'students.read' | 'students.manage',
  ): Promise<string> {
    const id = parseId(rawId);
    const found = await ctx.db.student.findFirst({
      where: { AND: [{ id }, studentScopeWhere(ctx, permission)] },
      select: { id: true },
    });
    if (!found) throw new NotFoundException('No such student');
    return found.id;
  }
}
