import type { DocumentDto, DocumentType } from '@school/types';

export interface DocumentRow {
  id: string;
  type: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  verifiedAt: Date | null;
  createdAt: Date;
}

export function toDocumentDto(d: DocumentRow): DocumentDto {
  return {
    id: d.id,
    type: d.type as DocumentType,
    fileName: d.fileName,
    contentType: d.contentType,
    sizeBytes: d.sizeBytes,
    verifiedAt: d.verifiedAt?.toISOString() ?? null,
    createdAt: d.createdAt.toISOString(),
  };
}

export const DOCUMENT_SELECT = {
  id: true,
  type: true,
  fileName: true,
  contentType: true,
  sizeBytes: true,
  verifiedAt: true,
  createdAt: true,
} as const;
