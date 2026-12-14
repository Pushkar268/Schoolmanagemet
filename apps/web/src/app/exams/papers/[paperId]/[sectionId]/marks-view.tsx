'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import type { MarksSheetDto } from '@school/types';
import { useSchoolData } from '@/components/academics';
import { Badge, Button, Card, ErrorText } from '@/components/ui';
import { errorMessage, schoolFetch } from '@/lib/api';

interface Draft {
  marks: string;
  absent: boolean;
}

export function MarksView() {
  const { paperId, sectionId } = useParams<{
    paperId: string;
    sectionId: string;
  }>();
  const [version, setVersion] = useState(0);
  const { data, error } = useSchoolData<MarksSheetDto>(
    `/exams/papers/${paperId}/sections/${sectionId}/marks`,
    version,
  );
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Unsaved edits; everyone else shows what is saved.
  const draftOf = (r: MarksSheetDto['rows'][number]): Draft =>
    drafts[r.studentId] ?? {
      marks: r.marks === null ? '' : String(r.marks),
      absent: r.absent,
    };

  async function save() {
    if (!data) return;
    const entries = [];
    for (const r of data.rows) {
      const d = draftOf(r);
      const text = d.marks.trim();
      const marks = d.absent || text === '' ? null : Number(text);
      if (
        marks !== null &&
        (Number.isNaN(marks) || marks < 0 || marks > data.paper.maxMarks)
      ) {
        setSaveError(`${r.name}: enter marks from 0 to ${data.paper.maxMarks}`);
        return;
      }
      entries.push({ studentId: r.studentId, marks, absent: d.absent });
    }
    setSaving(true);
    setSaveError(null);
    setMessage(null);
    try {
      const res = await schoolFetch<{ changed: number }>(
        `/exams/papers/${paperId}/sections/${sectionId}/marks`,
        'PUT',
        { entries },
      );
      setMessage(
        res.changed ? `Saved ${res.changed} changes.` : 'Nothing changed.',
      );
      setDrafts({});
      setVersion((v) => v + 1);
    } catch (e) {
      setSaveError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  if (error) return <ErrorText>{error}</ErrorText>;
  if (!data) return <p className="text-muted">Loading…</p>;
  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link
          href={`/exams/${data.exam.id}`}
          className="text-sm text-brand hover:underline"
        >
          ← {data.exam.name}
        </Link>
        <h1 className="text-xl font-semibold">
          {data.paper.subjectName}, {data.paper.className} {data.section.name}
        </h1>
        <p className="text-sm text-muted">
          Out of {data.paper.maxMarks}, pass marks {data.paper.passMarks}. Whole
          or half marks.{' '}
          {data.exam.status === 'published' ? (
            <Badge tone="good">Published: marks are locked</Badge>
          ) : null}
        </p>
      </div>
      <Card>
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="text-left text-muted">
              <th className="w-16 border-b border-line py-2">Roll</th>
              <th className="border-b border-line py-2">Student</th>
              <th className="w-32 border-b border-line py-2">Marks</th>
              <th className="w-24 border-b border-line py-2">Absent</th>
            </tr>
          </thead>
          <tbody>
            {data.rows.map((r) => {
              const d = draftOf(r);
              const value = Number(d.marks);
              const failing =
                !d.absent && d.marks !== '' && value < data.paper.passMarks;
              return (
                <tr key={r.studentId}>
                  <td className="border-b border-line py-2 text-muted">
                    {r.rollNumber ?? ''}
                  </td>
                  <td className="border-b border-line py-2 font-medium">
                    {r.name}
                  </td>
                  <td className="border-b border-line py-2">
                    <input
                      aria-label={`Marks of ${r.name}`}
                      inputMode="decimal"
                      disabled={!data.canEnter || d.absent}
                      className={`h-9 w-24 rounded-md border px-2 ${failing ? 'border-red-400 text-danger' : 'border-line'} disabled:bg-canvas`}
                      value={d.marks}
                      onChange={(e) =>
                        setDrafts((all) => ({
                          ...all,
                          [r.studentId]: { ...d, marks: e.target.value },
                        }))
                      }
                    />
                  </td>
                  <td className="border-b border-line py-2">
                    <input
                      type="checkbox"
                      aria-label={`${r.name} was absent`}
                      disabled={!data.canEnter}
                      checked={d.absent}
                      onChange={(e) =>
                        setDrafts((all) => ({
                          ...all,
                          [r.studentId]: {
                            marks: e.target.checked ? '' : d.marks,
                            absent: e.target.checked,
                          },
                        }))
                      }
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {data.canEnter ? (
          <div className="mt-4 flex items-center gap-3">
            <Button onClick={save} disabled={saving}>
              Save marks
            </Button>
            {message ? (
              <span className="text-sm text-green-700">{message}</span>
            ) : null}
          </div>
        ) : (
          <p className="mt-4 text-sm text-muted">
            You can view these marks only.
          </p>
        )}
        <ErrorText>{saveError}</ErrorText>
      </Card>
    </div>
  );
}
