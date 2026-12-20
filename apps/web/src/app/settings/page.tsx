'use client';

import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import {
  BOARDS,
  BOARD_LABELS,
  DAYS_OF_WEEK,
  DAY_OF_WEEK_LABELS,
  SETTINGS_SECTIONS,
  SETTINGS_SECTION_LABELS,
  type DayOfWeek,
  type SchoolSettings,
  type SchoolSettingsResponse,
  type SettingsSection,
} from '@school/types';
import { NotAllowed, SchoolShell } from '@/components/school-shell';
import {
  Badge,
  Button,
  Card,
  ErrorText,
  Field,
  SectionTitle,
  SelectField,
  TextAreaField,
} from '@/components/ui';
import { errorMessage, schoolFetch } from '@/lib/api';
import { useSchool } from '@/lib/use-school';

type Tab = SettingsSection;

/** One school's policy: Front office, Administration and Academics. */
function Settings() {
  const { can } = useSchool();
  const [data, setData] = useState<SchoolSettingsResponse | null>(null);
  const [tab, setTab] = useState<Tab>('frontOffice');
  const [error, setError] = useState<string | null>(null);
  const allowed = can('school.settings.read');

  useEffect(() => {
    if (!allowed) return;
    schoolFetch<SchoolSettingsResponse>('/settings')
      .then(setData)
      .catch((e: unknown) => setError(errorMessage(e)));
  }, [allowed]);

  if (!allowed) return <NotAllowed />;
  if (!data)
    return error ? (
      <ErrorText>{error}</ErrorText>
    ) : (
      <p className="text-muted">Loading…</p>
    );

  const canEdit = can('school.policy.manage');
  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">School settings</h1>
          <p className="text-sm text-muted">
            Policy for {data.school.name} only. Other schools are not changed.
          </p>
        </div>
        {canEdit ? null : <Badge>View only</Badge>}
      </header>
      <nav
        role="tablist"
        aria-label="Settings sections"
        className="flex flex-wrap gap-1 border-b border-line"
      >
        {SETTINGS_SECTIONS.map((s) => (
          <button
            key={s}
            role="tab"
            aria-selected={tab === s}
            onClick={() => setTab(s)}
            className={`-mb-px border-b-2 px-4 py-2 text-sm ${tab === s ? 'border-brand font-medium text-brand' : 'border-transparent text-muted hover:text-ink'}`}
          >
            {SETTINGS_SECTION_LABELS[s]}
          </button>
        ))}
      </nav>
      {tab === 'frontOffice' ? (
        <FrontOffice data={data} canEdit={canEdit} onSaved={setData} />
      ) : null}
      {tab === 'administration' ? (
        <Administration
          data={data}
          canEdit={canEdit}
          canModules={can('school.modules.manage')}
          onSaved={setData}
        />
      ) : null}
      {tab === 'academics' ? (
        <Academics data={data} canEdit={canEdit} onSaved={setData} />
      ) : null}
    </div>
  );
}

interface SectionProps {
  data: SchoolSettingsResponse;
  canEdit: boolean;
  onSaved: (d: SchoolSettingsResponse) => void;
}

/** Saves one section and reports the result under the form. */
function useSave<S extends SettingsSection>(
  section: S,
  onSaved: (d: SchoolSettingsResponse) => void,
) {
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  async function save(value: SchoolSettings[S] & { schoolName?: string }) {
    setError(null);
    setSaved(false);
    setBusy(true);
    try {
      onSaved(
        await schoolFetch<SchoolSettingsResponse>(
          `/settings/${section}`,
          'PUT',
          value,
        ),
      );
      setSaved(true);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return { save, error, saved, busy };
}

function SaveRow({
  canEdit,
  busy,
  saved,
  error,
}: {
  canEdit: boolean;
  busy: boolean;
  saved: boolean;
  error: string | null;
}) {
  if (!canEdit) return null;
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button type="submit" disabled={busy}>
        {busy ? 'Saving…' : 'Save'}
      </Button>
      {saved ? <span className="text-sm text-green-700">Saved</span> : null}
      <ErrorText>{error}</ErrorText>
    </div>
  );
}

function Toggle({
  label,
  hint,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  hint?: ReactNode;
  checked: boolean;
  disabled?: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex items-start gap-3 text-sm">
      <input
        type="checkbox"
        className="mt-0.5 h-5 w-5 accent-brand"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span>
        <span className="block font-medium">{label}</span>
        {hint ? <span className="text-xs text-muted">{hint}</span> : null}
      </span>
    </label>
  );
}

function FrontOffice({ data, canEdit, onSaved }: SectionProps) {
  const [v, setV] = useState(data.settings.frontOffice);
  const { save, error, saved, busy } = useSave('frontOffice', onSaved);
  const example = `${v.admissionNumberPrefix.toUpperCase()}2026-0001`;
  function submit(e: FormEvent) {
    e.preventDefault();
    void save(v);
  }
  return (
    <Card>
      <form onSubmit={submit} className="flex flex-col gap-5">
        <SectionTitle>Admissions</SectionTitle>
        <Toggle
          label="Admissions are open"
          hint="When off, the front office cannot record new enquiries or applications."
          checked={v.admissionsOpen}
          disabled={!canEdit}
          onChange={(admissionsOpen) => setV({ ...v, admissionsOpen })}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Admission number prefix"
            hint={`New admissions are numbered like ${example}`}
            value={v.admissionNumberPrefix}
            maxLength={8}
            disabled={!canEdit}
            onChange={(e) =>
              setV({ ...v, admissionNumberPrefix: e.target.value })
            }
          />
          <Field
            label="Follow up enquiries after (days)"
            type="number"
            min={1}
            max={30}
            value={v.enquiryFollowUpDays}
            disabled={!canEdit}
            onChange={(e) =>
              setV({ ...v, enquiryFollowUpDays: Number(e.target.value) })
            }
          />
        </div>
        <SectionTitle>Office hours</SectionTitle>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Opens at"
            type="time"
            value={v.officeOpensAt}
            disabled={!canEdit}
            onChange={(e) => setV({ ...v, officeOpensAt: e.target.value })}
          />
          <Field
            label="Closes at"
            type="time"
            value={v.officeClosesAt}
            disabled={!canEdit}
            onChange={(e) => setV({ ...v, officeClosesAt: e.target.value })}
          />
        </div>
        <SaveRow canEdit={canEdit} busy={busy} saved={saved} error={error} />
      </form>
    </Card>
  );
}

function Administration({
  data,
  canEdit,
  canModules,
  onSaved,
}: SectionProps & { canModules: boolean }) {
  const [v, setV] = useState(data.settings.administration);
  const [schoolName, setSchoolName] = useState(data.school.name);
  const { save, error, saved, busy } = useSave('administration', onSaved);
  function submit(e: FormEvent) {
    e.preventDefault();
    void save({ ...v, schoolName });
  }
  return (
    <div className="flex flex-col gap-6">
      <Card>
        <form onSubmit={submit} className="flex flex-col gap-5">
          <SectionTitle>School profile</SectionTitle>
          <Field
            label="School name"
            value={schoolName}
            required
            minLength={2}
            disabled={!canEdit}
            onChange={(e) => setSchoolName(e.target.value)}
          />
          <TextAreaField
            label="Address"
            value={v.address}
            disabled={!canEdit}
            onChange={(e) => setV({ ...v, address: e.target.value })}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Office phone"
              value={v.phone}
              disabled={!canEdit}
              onChange={(e) => setV({ ...v, phone: e.target.value })}
            />
            <Field
              label="Office email"
              type="email"
              value={v.email}
              disabled={!canEdit}
              onChange={(e) => setV({ ...v, email: e.target.value })}
            />
            <SelectField
              label="Board"
              value={v.board}
              disabled={!canEdit}
              onChange={(e) =>
                setV({ ...v, board: e.target.value as typeof v.board })
              }
            >
              {BOARDS.map((b) => (
                <option key={b} value={b}>
                  {BOARD_LABELS[b]}
                </option>
              ))}
            </SelectField>
            <Field
              label="Affiliation number"
              value={v.affiliationNumber}
              disabled={!canEdit}
              onChange={(e) =>
                setV({ ...v, affiliationNumber: e.target.value })
              }
            />
          </div>
          <SaveRow canEdit={canEdit} busy={busy} saved={saved} error={error} />
        </form>
      </Card>
      <Modules data={data} canEdit={canModules} onSaved={onSaved} />
    </div>
  );
}

function Modules({ data, canEdit, onSaved }: SectionProps) {
  const [modules, setModules] = useState(data.modules);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSaved(false);
    setBusy(true);
    try {
      const res = await schoolFetch<SchoolSettingsResponse>('/modules', 'PUT', {
        modules: modules.map((m) => ({ key: m.key, enabled: m.enabled })),
      });
      onSaved(res);
      setModules(res.modules);
      setSaved(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <SectionTitle
          action={canEdit ? null : <Badge>School admin or super admin</Badge>}
        >
          Modules
        </SectionTitle>
        <p className="text-sm text-muted">
          A module that is off is hidden from everyone at this school.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          {modules.map((m) => (
            <Toggle
              key={m.key}
              label={m.label}
              checked={m.enabled}
              disabled={!canEdit}
              onChange={(enabled) =>
                setModules(
                  modules.map((x) => (x.key === m.key ? { ...x, enabled } : x)),
                )
              }
            />
          ))}
        </div>
        <SaveRow canEdit={canEdit} busy={busy} saved={saved} error={error} />
      </form>
    </Card>
  );
}

function Academics({ data, canEdit, onSaved }: SectionProps) {
  const [v, setV] = useState(data.settings.academics);
  const { save, error, saved, busy } = useSave('academics', onSaved);
  function toggleDay(day: DayOfWeek, on: boolean) {
    const days = on
      ? [...v.workingDays, day]
      : v.workingDays.filter((d) => d !== day);
    setV({ ...v, workingDays: days });
  }
  function submit(e: FormEvent) {
    e.preventDefault();
    void save(v);
  }
  return (
    <Card>
      <form onSubmit={submit} className="flex flex-col gap-5">
        <SectionTitle>Working days</SectionTitle>
        <p className="-mt-3 text-sm text-muted">
          Attendance cannot be recorded on a day the school does not work.
        </p>
        <div className="flex flex-wrap gap-x-6 gap-y-3">
          {DAYS_OF_WEEK.map((d) => (
            <Toggle
              key={d}
              label={DAY_OF_WEEK_LABELS[d]}
              checked={v.workingDays.includes(d)}
              disabled={!canEdit}
              onChange={(on) => toggleDay(d, on)}
            />
          ))}
        </div>
        <SectionTitle>Results and attendance</SectionTitle>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Minimum attendance (%)"
            type="number"
            min={0}
            max={100}
            value={v.minAttendancePercent}
            disabled={!canEdit}
            onChange={(e) =>
              setV({ ...v, minAttendancePercent: Number(e.target.value) })
            }
          />
          <Field
            label="Default pass mark (%)"
            type="number"
            min={0}
            max={100}
            value={v.defaultPassPercent}
            disabled={!canEdit}
            onChange={(e) =>
              setV({ ...v, defaultPassPercent: Number(e.target.value) })
            }
          />
        </div>
        <SaveRow canEdit={canEdit} busy={busy} saved={saved} error={error} />
      </form>
    </Card>
  );
}

export default function SettingsPage() {
  return (
    <SchoolShell>
      <Settings />
    </SchoolShell>
  );
}
