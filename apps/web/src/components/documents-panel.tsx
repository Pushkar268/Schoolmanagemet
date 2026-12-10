'use client';

import { useState, type FormEvent } from 'react';
import {
  DOCUMENT_MAX_BYTES,
  DOCUMENT_TYPES,
  DOCUMENT_TYPE_LABELS,
  type DocumentDto,
  type DocumentType,
} from '@school/types';
import { Badge, Button, ErrorText, SelectField } from '@/components/ui';
import {
  errorMessage,
  schoolDownload,
  schoolFetch,
  schoolUpload,
} from '@/lib/api';
import { formatBytes, formatDate } from '@/lib/format';

/** Lists, uploads, verifies and downloads the documents under basePath. */
export function DocumentsPanel({
  basePath,
  documents,
  canUpload,
  canVerify,
  canDelete = false,
  onChange,
}: {
  basePath: string;
  documents: DocumentDto[];
  canUpload: boolean;
  canVerify: boolean;
  canDelete?: boolean;
  onChange: () => void;
}) {
  const [type, setType] = useState<DocumentType>('birth_certificate');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function upload(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const file = (form.elements.namedItem('file') as HTMLInputElement)
      .files?.[0];
    if (!file) return setError('Choose a file');
    if (file.size > DOCUMENT_MAX_BYTES)
      return setError('Files can be at most 5 MB');
    setBusy(true);
    setError(null);
    try {
      await schoolUpload(basePath, file, { type });
      form.reset();
      onChange();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function act(fn: () => Promise<unknown>) {
    setError(null);
    try {
      await fn();
      onChange();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {documents.length === 0 ? (
        <p className="text-sm text-muted">No documents yet.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-line">
          {documents.map((d) => (
            <li
              key={d.id}
              className="flex flex-wrap items-center justify-between gap-2 py-2"
            >
              <div>
                <p className="text-sm font-medium">
                  {DOCUMENT_TYPE_LABELS[d.type]}{' '}
                  {d.verifiedAt ? (
                    <Badge tone="good">Verified</Badge>
                  ) : (
                    <Badge tone="warn">Not verified</Badge>
                  )}
                </p>
                <p className="text-xs text-muted">
                  {d.fileName} · {formatBytes(d.sizeBytes)} · added{' '}
                  {formatDate(d.createdAt)}
                </p>
              </div>
              <div className="flex gap-1">
                <Button
                  variant="ghost"
                  onClick={() =>
                    act(() =>
                      schoolDownload(`${basePath}/${d.id}/file`, d.fileName),
                    )
                  }
                >
                  Download
                </Button>
                {canVerify && !d.verifiedAt ? (
                  <Button
                    variant="ghost"
                    onClick={() =>
                      act(() =>
                        schoolFetch(`${basePath}/${d.id}/verify`, 'POST'),
                      )
                    }
                  >
                    Mark verified
                  </Button>
                ) : null}
                {canDelete ? (
                  <Button
                    variant="ghost"
                    onClick={() =>
                      act(() => schoolFetch(`${basePath}/${d.id}`, 'DELETE'))
                    }
                  >
                    Remove
                  </Button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
      {canUpload ? (
        <form onSubmit={upload} className="flex flex-wrap items-end gap-3">
          <div className="w-56">
            <SelectField
              label="Document"
              value={type}
              onChange={(e) => setType(e.target.value as DocumentType)}
            >
              {DOCUMENT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {DOCUMENT_TYPE_LABELS[t]}
                </option>
              ))}
            </SelectField>
          </div>
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="font-medium">
              File (PDF, JPEG or PNG, up to 5 MB)
            </span>
            <input
              name="file"
              type="file"
              accept="application/pdf,image/jpeg,image/png"
              className="text-sm"
            />
          </label>
          <Button type="submit" variant="outline" disabled={busy}>
            {busy ? 'Uploading…' : 'Upload'}
          </Button>
        </form>
      ) : null}
      <ErrorText>{error}</ErrorText>
    </div>
  );
}
