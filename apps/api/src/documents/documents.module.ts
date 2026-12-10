import { Module } from '@nestjs/common';
import {
  ApplicationDocumentsController,
  StudentDocumentsController,
} from './documents.controller.js';
import { DocumentsService } from './documents.service.js';

@Module({
  controllers: [ApplicationDocumentsController, StudentDocumentsController],
  providers: [DocumentsService],
})
export class DocumentsModule {}
