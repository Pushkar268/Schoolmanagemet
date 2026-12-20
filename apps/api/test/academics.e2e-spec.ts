import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { DevOtpSender } from '../src/auth/otp-sender.js';
import { todayInIndia } from '../src/common/http.js';
import { createScopedClient } from '../src/database/tenancy.js';
import type { PrismaClient } from '../src/generated/prisma/client.js';
import {
  createSchool,
  createStructure,
  type SchoolFixture,
  type SchoolStructure,
  createSuperAdmin,
} from './fixtures.js';
import {
  createTestApp,
  email,
  ownerClient,
  phone,
  signInWithEmail,
  signInWithPhone,
  slug,
} from './helpers.js';

const shift = (date: string, days: number) =>
  new Date(new Date(`${date}T00:00:00Z`).getTime() + days * 86_400_000)
    .toISOString()
    .slice(0, 10);

describe('academics', () => {
  let app: INestApplication;
  let otp: DevOtpSender;
  let owner: PrismaClient;
  let school: SchoolFixture;
  let s: SchoolStructure;
  const cookies: Record<string, string[]> = {};
  const PARENT = phone();
  const STUDENT = phone();
  const S = slug('acad');
  const ids: Record<string, string> = {};
  const today = todayInIndia();

  const as = (who: string) => {
    const agent =
      (method: 'get' | 'post' | 'patch' | 'put' | 'delete') => (path: string) =>
        request(app.getHttpServer())
          [method](`/api/school${path}`)
          .set('Cookie', cookies[who]!)
          .set('x-school-slug', school.slug);
    return {
      get: agent('get'),
      post: agent('post'),
      patch: agent('patch'),
      put: agent('put'),
      delete: agent('delete'),
    };
  };

  beforeAll(async () => {
    owner = ownerClient();
    school = await createSchool(owner, S, [
      { key: 'admin', login: email('admin', S), role: 'school_admin' },
      { key: 'principal', login: email('principal', S), role: 'principal' },
      { key: 'front', login: email('front', S), role: 'front_office' },
      { key: 'teacher', login: email('teacher', S), role: 'teacher' },
      { key: 'teacher2', login: email('teacher2', S), role: 'teacher' },
      { key: 'parent', login: PARENT, role: 'parent' },
    ]);
    // "teacher" is class teacher of Class 1 A.
    s = await createStructure(owner, school.id, school.users.teacher);
    const db = createScopedClient(owner, {
      schoolId: school.id,
      platformAdmin: true,
    });
    // The current year always contains today, whenever the tests run.
    await db.academicYear.update({
      where: { id: s.yearId },
      data: {
        startDate: new Date(`${shift(today, -150)}T00:00:00Z`),
        endDate: new Date(`${shift(today, 150)}T00:00:00Z`),
      },
    });
    const guardian = await db.guardian.create({
      data: {
        schoolId: school.id,
        name: 'Meera',
        relation: 'mother',
        phoneNumber: PARENT,
      },
    });
    for (const [key, first, section, roll] of [
      ['asha', 'Asha', s.sectionA, 1],
      ['kabir', 'Kabir', s.sectionA, 2],
      ['zoya', 'Zoya', s.sectionB, 1],
    ] as const) {
      const st = await db.student.create({
        data: {
          schoolId: school.id,
          admissionNumber: `${key}-${S}`,
          firstName: first,
          dateOfBirth: new Date('2019-01-01'),
          gender: 'female',
          admittedOn: new Date('2025-04-01'),
        },
      });
      await db.enrolment.create({
        data: {
          schoolId: school.id,
          studentId: st.id,
          academicYearId: s.yearId,
          sectionId: section,
          rollNumber: roll,
        },
      });
      ids[key] = st.id;
    }
    await db.studentGuardian.create({
      data: {
        schoolId: school.id,
        studentId: ids.asha!,
        guardianId: guardian.id,
        isPrimary: true,
      },
    });

    ({ app, otp } = await createTestApp());
    for (const key of ['admin', 'principal', 'front', 'teacher', 'teacher2']) {
      cookies[key] = await signInWithEmail(app, email(key, S));
    }
    {
      await createSuperAdmin(owner, email('super', S));
      cookies.super = await signInWithEmail(app, email('super', S));
    }
    cookies.parent = await signInWithPhone(app, otp, PARENT);
  });

  afterAll(async () => {
    await app.close();
    await owner.$disconnect();
  });

  describe('subjects, periods and teachers', () => {
    it('lets the admin set up subjects and periods, and no one else', async () => {
      for (const [name, sortOrder] of [
        ['Mathematics', 1],
        ['English', 2],
      ] as const) {
        const res = await as('admin')
          .post('/academics/subjects')
          .send({ name, code: name.slice(0, 3).toUpperCase(), sortOrder })
          .expect(201);
        ids[name] = res.body.id;
      }
      await as('admin')
        .post('/academics/subjects')
        .send({ name: 'Mathematics' })
        .expect(409);
      await as('teacher')
        .post('/academics/subjects')
        .send({ name: 'Art' })
        .expect(403);
      await as('principal')
        .post('/academics/subjects')
        .send({ name: 'Art' })
        .expect(403);

      for (const [name, startTime, endTime, sortOrder, isBreak] of [
        ['Period 1', '08:00', '08:40', 1, false],
        ['Period 2', '08:40', '09:20', 2, false],
        ['Break', '09:20', '09:40', 3, true],
      ] as const) {
        const res = await as('admin')
          .post('/academics/periods')
          .send({ name, startTime, endTime, sortOrder, isBreak })
          .expect(201);
        ids[name] = res.body.id;
      }
      await as('admin')
        .post('/academics/periods')
        .send({ name: 'Bad', startTime: '10:00', endTime: '09:00' })
        .expect(400);
      await as('admin')
        .patch(`/academics/periods/${ids['Period 2']}`)
        .send({ endTime: '08:30' })
        .expect(400);

      const periods = await as('parent').get('/academics/periods').expect(200);
      expect(periods.body.map((p: { name: string }) => p.name)).toEqual([
        'Period 1',
        'Period 2',
        'Break',
      ]);
    });

    it('assigns teachers to subjects in sections, only real teachers', async () => {
      for (const [teacher, section, subject] of [
        ['teacher', s.sectionA, 'Mathematics'],
        ['teacher2', s.sectionA, 'English'],
        ['teacher2', s.sectionB, 'Mathematics'],
      ] as const) {
        await as('admin')
          .put('/academics/assignments')
          .send({
            academicYearId: s.yearId,
            sectionId: section,
            subjectId: ids[subject],
            teacherUserId: school.users[teacher],
          })
          .expect(200);
      }
      await as('admin')
        .put('/academics/assignments')
        .send({
          academicYearId: s.yearId,
          sectionId: s.sectionB,
          subjectId: ids.English,
          teacherUserId: school.users.front,
        })
        .expect(400);

      const list = await as('principal')
        .get('/academics/assignments')
        .expect(200);
      expect(list.body).toHaveLength(3);
      await as('teacher').get('/academics/assignments').expect(403);

      const mine = await as('teacher').get('/academics/my-classes').expect(200);
      expect(mine.body.sections).toEqual([
        expect.objectContaining({
          sectionId: s.sectionA,
          isClassTeacher: true,
          subjects: [{ id: ids.Mathematics, name: 'Mathematics' }],
        }),
      ]);
      const other = await as('teacher2')
        .get('/academics/my-classes')
        .expect(200);
      expect(
        other.body.sections.map((x: { sectionId: string }) => x.sectionId),
      ).toEqual([s.sectionA, s.sectionB]);
    });

    it('lets subject teachers read the students they teach', async () => {
      await as('teacher2').get(`/students/${ids.asha}`).expect(200);
      const list = await as('teacher2').get('/students').expect(200);
      expect(list.body.total).toBe(3);
    });
  });

  describe('timetable', () => {
    const slot = (
      section: string,
      dayOfWeek: number,
      period: string,
      subject: string | null,
    ) =>
      as('admin')
        .put(`/timetable/sections/${section}/slots`)
        .send({
          dayOfWeek,
          periodId: ids[period],
          subjectId: subject ? ids[subject] : null,
        });

    it('builds a week and never double-books a teacher', async () => {
      await slot(s.sectionA, 1, 'Period 1', 'Mathematics').expect(200);
      await slot(s.sectionB, 1, 'Period 1', 'Mathematics').expect(200);
      const week = await slot(s.sectionA, 1, 'Period 2', 'English').expect(200);
      expect(week.body.slots).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            dayOfWeek: 1,
            periodId: ids['Period 2'],
            subject: { id: ids.English, name: 'English' },
            teacher: { userId: school.users.teacher2, name: 'teacher2' },
          }),
        ]),
      );
      // teacher2 is already in 1 A on Monday, period 2.
      await slot(s.sectionB, 1, 'Period 2', 'Mathematics').expect(409);
      await slot(s.sectionB, 2, 'Break', 'Mathematics').expect(400);
      await as('teacher')
        .put(`/timetable/sections/${s.sectionA}/slots`)
        .send({
          dayOfWeek: 2,
          periodId: ids['Period 1'],
          subjectId: ids.English,
        })
        .expect(403);
      await as('admin')
        .put(`/timetable/sections/${s.sectionA}/slots`)
        .send({
          dayOfWeek: 7,
          periodId: ids['Period 1'],
          subjectId: ids.English,
        })
        .expect(400);
    });

    it('moves the timetable with the teacher and refuses a clash', async () => {
      // teacher teaches 1 A on Monday period 1; giving them 1 B maths too
      // would put them in both sections at once.
      await as('admin')
        .put('/academics/assignments')
        .send({
          academicYearId: s.yearId,
          sectionId: s.sectionB,
          subjectId: ids.Mathematics,
          teacherUserId: school.users.teacher,
        })
        .expect(409);
      const still = await owner.teachingAssignment.findFirstOrThrow({
        where: { sectionId: s.sectionB, subjectId: ids.Mathematics },
      });
      expect(still.teacherUserId).toBe(school.users.teacher2);
      // Only the super admin deletes (ADR-008); a used period still cannot go.
      await as('admin')
        .delete(`/academics/periods/${ids['Period 1']}`)
        .expect(403);
      await as('super')
        .delete(`/academics/periods/${ids['Period 1']}`)
        .expect(409);
    });

    it('shows each teacher their week and keeps edits with the admin', async () => {
      const mine = await as('teacher').get('/timetable/mine').expect(200);
      expect(mine.body.slots).toEqual([
        expect.objectContaining({
          dayOfWeek: 1,
          periodId: ids['Period 1'],
          section: { id: s.sectionA, name: 'A', className: 'Class 1' },
        }),
      ]);
      const t2 = await as('principal')
        .get(`/timetable/teachers/${school.users.teacher2}`)
        .expect(200);
      expect(t2.body.slots).toHaveLength(2);
      await as('teacher')
        .get(`/timetable/teachers/${school.users.teacher2}`)
        .expect(403);
      await as('parent').get(`/timetable/sections/${s.sectionA}`).expect(403);
    });
  });

  describe('attendance', () => {
    const register = (date: string, statuses: Record<string, string>) => ({
      date,
      entries: Object.entries(statuses).map(([key, status]) => ({
        studentId: ids[key],
        status,
      })),
    });

    it('refuses attendance on a day the school does not work', async () => {
      const day = new Date(`${today}T00:00:00Z`).getUTCDay();
      const others = [0, 1, 2, 3, 4, 5, 6].filter((d) => d !== day);
      const academics = (workingDays: number[]) => ({
        workingDays,
        minAttendancePercent: 75,
        defaultPassPercent: 33,
      });
      await as('principal')
        .put('/settings/academics')
        .send(academics(others))
        .expect(200);
      try {
        const view = await as('teacher')
          .get(`/attendance/sections/${s.sectionA}?date=${today}`)
          .expect(200);
        expect(view.body.canMark).toBe(false);
        const refused = await as('teacher')
          .put(`/attendance/sections/${s.sectionA}`)
          .send(register(today, { asha: 'present', kabir: 'absent' }))
          .expect(400);
        expect(refused.body.message).toMatch(/does not work on/);
      } finally {
        await as('principal')
          .put('/settings/academics')
          .send(academics([0, 1, 2, 3, 4, 5, 6]))
          .expect(200);
      }
    });

    it('lets the class teacher take today’s attendance for everyone', async () => {
      const before = await as('teacher')
        .get(`/attendance/sections/${s.sectionA}?date=${today}`)
        .expect(200);
      expect(before.body).toMatchObject({ canMark: true, register: null });
      expect(
        before.body.students.map((x: { name: string; status: null }) => [
          x.name,
          x.status,
        ]),
      ).toEqual([
        ['Asha', null],
        ['Kabir', null],
      ]);

      await as('teacher')
        .put(`/attendance/sections/${s.sectionA}`)
        .send(register(today, { asha: 'present' }))
        .expect(400);
      await as('teacher')
        .put(`/attendance/sections/${s.sectionA}`)
        .send(
          register(today, {
            asha: 'present',
            kabir: 'absent',
            zoya: 'present',
          }),
        )
        .expect(400);
      const saved = await as('teacher')
        .put(`/attendance/sections/${s.sectionA}`)
        .send(register(today, { asha: 'present', kabir: 'absent' }))
        .expect(200);
      expect(saved.body.counts).toMatchObject({ present: 1, absent: 1 });

      // A correction the same day replaces the register and is audited.
      await as('teacher')
        .put(`/attendance/sections/${s.sectionA}`)
        .send(register(today, { asha: 'present', kabir: 'late' }))
        .expect(200);
      const after = await as('teacher')
        .get(`/attendance/sections/${s.sectionA}`)
        .expect(200);
      expect(after.body.register.takenBy).toBe('teacher');
      expect(
        after.body.students.map((x: { status: string }) => x.status),
      ).toEqual(['present', 'late']);
      const audits = await owner.auditLog.findMany({
        where: { schoolId: school.id, entityType: 'attendance_register' },
      });
      expect(audits.map((a) => a.action).sort()).toEqual([
        'attendance.corrected',
        'attendance.taken',
      ]);
    });

    it('keeps teachers to their own section and to today', async () => {
      await as('teacher')
        .put(`/attendance/sections/${s.sectionA}`)
        .send(register(shift(today, -1), { asha: 'present', kabir: 'present' }))
        .expect(400);
      await as('teacher').get(`/attendance/sections/${s.sectionB}`).expect(403);
      // teacher2 teaches 1 A but is not its class teacher.
      const read = await as('teacher2')
        .get(`/attendance/sections/${s.sectionA}`)
        .expect(200);
      expect(read.body.canMark).toBe(false);
      await as('teacher2')
        .put(`/attendance/sections/${s.sectionA}`)
        .send(register(today, { asha: 'absent', kabir: 'absent' }))
        .expect(403);
      await as('principal')
        .put(`/attendance/sections/${s.sectionA}`)
        .send(register(today, { asha: 'absent', kabir: 'absent' }))
        .expect(403);
    });

    it('lets the admin correct a past day but never record the future', async () => {
      await as('admin')
        .put(`/attendance/sections/${s.sectionA}`)
        .send(register(shift(today, -3), { asha: 'absent', kabir: 'present' }))
        .expect(200);
      await as('admin')
        .put(`/attendance/sections/${s.sectionA}`)
        .send(register(shift(today, 1), { asha: 'absent', kabir: 'present' }))
        .expect(400);
      await as('admin')
        .put(`/attendance/sections/${s.sectionA}`)
        .send(
          register(shift(today, -200), { asha: 'absent', kabir: 'present' }),
        )
        .expect(400);
    });

    it('shows the principal which sections have not taken attendance', async () => {
      const res = await as('principal').get('/attendance/overview').expect(200);
      expect(res.body.date).toBe(today);
      const byName = Object.fromEntries(
        res.body.sections.map(
          (x: { className: string; sectionName: string }) => [
            `${x.className} ${x.sectionName}`,
            x,
          ],
        ),
      );
      expect(byName['Class 1 A']).toMatchObject({
        taken: true,
        enrolled: 2,
        classTeacher: 'teacher',
      });
      expect(byName['Class 1 B']).toMatchObject({ taken: false, enrolled: 1 });
      expect(res.body.totals).toMatchObject({
        sections: 2,
        taken: 1,
        present: 2,
      });
      await as('teacher').get('/attendance/overview').expect(403);
      await as('parent').get('/attendance/overview').expect(403);
    });
  });

  describe('exams and marks', () => {
    const sheet = (paper: string, section: string) =>
      `/exams/papers/${ids[paper]}/sections/${section}/marks`;

    it('lets the principal set up an exam and its papers', async () => {
      await as('teacher')
        .post('/exams')
        .send({ academicYearId: s.yearId, name: 'Term 1' })
        .expect(403);
      const exam = await as('principal')
        .post('/exams')
        .send({
          academicYearId: s.yearId,
          name: 'Term 1',
          startsOn: shift(today, -10),
          endsOn: shift(today, -5),
        })
        .expect(201);
      ids.exam = exam.body.id;
      expect(exam.body.status).toBe('draft');
      await as('principal')
        .post('/exams')
        .send({ academicYearId: s.yearId, name: 'Term 1' })
        .expect(409);

      for (const [subject, maxMarks, passMarks] of [
        ['Mathematics', 100, 33],
        ['English', 50, 17],
      ] as const) {
        const paper = await as('principal')
          .post(`/exams/${ids.exam}/papers`)
          .send({
            classId: s.classId,
            subjectId: ids[subject],
            maxMarks,
            passMarks,
          })
          .expect(201);
        ids[`paper:${subject}`] = paper.body.id;
      }
      await as('principal')
        .post(`/exams/${ids.exam}/papers`)
        .send({
          classId: s.classId,
          subjectId: ids.English,
          maxMarks: 50,
          passMarks: 17,
        })
        .expect(409);
      await as('principal')
        .post(`/exams/${ids.exam}/papers`)
        .send({
          classId: s.otherClassId,
          subjectId: ids.English,
          maxMarks: 50,
          passMarks: 60,
        })
        .expect(400);
    });

    it('lets each subject teacher enter only their own marks', async () => {
      const mine = await as('teacher')
        .get(sheet('paper:Mathematics', s.sectionA))
        .expect(200);
      expect(mine.body.canEnter).toBe(true);
      expect(mine.body.rows).toHaveLength(2);

      const saved = await as('teacher')
        .put(sheet('paper:Mathematics', s.sectionA))
        .send({
          entries: [
            { studentId: ids.asha, marks: 91, absent: false },
            { studentId: ids.kabir, marks: null, absent: true },
          ],
        })
        .expect(200);
      expect(saved.body).toEqual({ saved: 2, changed: 2 });
      // Saving the same marks again changes nothing.
      const again = await as('teacher')
        .put(sheet('paper:Mathematics', s.sectionA))
        .send({ entries: [{ studentId: ids.asha, marks: 91, absent: false }] })
        .expect(200);
      expect(again.body.changed).toBe(0);

      await as('teacher')
        .put(sheet('paper:English', s.sectionA))
        .send({ entries: [{ studentId: ids.asha, marks: 40, absent: false }] })
        .expect(403);
      await as('teacher')
        .get(sheet('paper:Mathematics', s.sectionB))
        .expect(403);
      await as('teacher2')
        .put(sheet('paper:English', s.sectionA))
        .send({
          entries: [
            { studentId: ids.asha, marks: 45.5, absent: false },
            { studentId: ids.kabir, marks: 20, absent: false },
          ],
        })
        .expect(200);
      for (const entries of [
        [{ studentId: ids.asha, marks: 51, absent: false }],
        [{ studentId: ids.asha, marks: 40.25, absent: false }],
        [{ studentId: ids.zoya, marks: 40, absent: false }],
      ]) {
        await as('teacher2')
          .put(sheet('paper:English', s.sectionA))
          .send({ entries })
          .expect(400);
      }
      const t2 = await as('teacher2')
        .get(sheet('paper:Mathematics', s.sectionB))
        .expect(200);
      expect(t2.body.canEnter).toBe(true);
      await as('principal')
        .put(sheet('paper:English', s.sectionA))
        .send({ entries: [{ studentId: ids.asha, marks: 1, absent: false }] })
        .expect(403);
    });

    it('shows teachers their papers and the principal the progress', async () => {
      const t = await as('teacher').get(`/exams/${ids.exam}`).expect(200);
      expect(
        t.body.papers.map(
          (p: {
            subjectName: string;
            sections: {
              sectionName: string;
              canEnter: boolean;
              entered: number;
            }[];
          }) => [
            p.subjectName,
            p.sections.map((x) => [x.sectionName, x.canEnter, x.entered]),
          ],
        ),
      ).toEqual([
        ['Mathematics', [['A', true, 2]]],
        ['English', [['A', false, 2]]],
      ]);
      const list = await as('principal').get('/exams').expect(200);
      expect(list.body[0].progress).toEqual({ entered: 4, expected: 6 });
      await as('parent').get('/exams').expect(403);
    });

    it('tabulates a section with totals and grades', async () => {
      const res = await as('teacher')
        .get(`/exams/${ids.exam}/results/${s.sectionA}`)
        .expect(200);
      expect(
        res.body.subjects.map((x: { subjectName: string }) => x.subjectName),
      ).toEqual(['Mathematics', 'English']);
      const [asha, kabir] = res.body.students;
      expect(asha.summary).toMatchObject({
        obtained: 136.5,
        max: 150,
        percent: 91,
        grade: 'A1',
        passed: true,
      });
      expect(asha.marks[0]).toEqual({ marks: 91, absent: false, grade: 'A1' });
      expect(kabir.marks[0]).toEqual({ marks: null, absent: true, grade: 'E' });
      expect(kabir.summary).toMatchObject({ obtained: 20, passed: false });
      await as('teacher')
        .get(`/exams/${ids.exam}/results/${s.sectionB}`)
        .expect(403);
    });

    it('keeps drafts from families and locks marks once published', async () => {
      const draft = await as('parent')
        .get(`/my/students/${ids.asha}/report-card`)
        .expect(200);
      expect(draft.body.exams).toEqual([]);

      await as('teacher').post(`/exams/${ids.exam}/publish`).expect(403);
      const published = await as('principal')
        .post(`/exams/${ids.exam}/publish`)
        .expect(201);
      expect(published.body.status).toBe('published');
      await as('teacher')
        .put(sheet('paper:Mathematics', s.sectionA))
        .send({ entries: [{ studentId: ids.asha, marks: 99, absent: false }] })
        .expect(409);
      await as('principal')
        .patch(`/exams/papers/${ids['paper:Mathematics']}`)
        .send({ maxMarks: 80 })
        .expect(409);

      const card = await as('parent')
        .get(`/my/students/${ids.asha}/report-card`)
        .expect(200);
      expect(card.body.student).toMatchObject({
        name: 'Asha',
        className: 'Class 1 A',
        rollNumber: 1,
      });
      expect(card.body.exams).toHaveLength(1);
      expect(card.body.exams[0].subjects).toEqual([
        expect.objectContaining({
          subjectName: 'Mathematics',
          marks: 91,
          grade: 'A1',
        }),
        expect.objectContaining({
          subjectName: 'English',
          marks: 45.5,
          grade: 'A1',
        }),
      ]);
      expect(card.body.attendance.workingDays).toBe(2);
      await as('parent')
        .get(`/my/students/${ids.kabir}/report-card`)
        .expect(404);
    });

    it('lets the principal unpublish with a reason, and audits it all', async () => {
      await as('principal')
        .post(`/exams/${ids.exam}/unpublish`)
        .send({})
        .expect(400);
      const res = await as('principal')
        .post(`/exams/${ids.exam}/unpublish`)
        .send({ reason: 'English marks of Kabir were wrong' })
        .expect(201);
      expect(res.body.status).toBe('draft');
      const actions = (
        await owner.auditLog.findMany({
          where: { schoolId: school.id, action: { startsWith: 'exam' } },
        })
      ).map((a) => a.action);
      expect(actions).toEqual(
        expect.arrayContaining([
          'exam.created',
          'exam.published',
          'exam.unpublished',
        ]),
      );
      const marks = await owner.auditLog.findMany({
        where: { schoolId: school.id, action: 'marks.saved' },
      });
      expect(marks).toHaveLength(2);
      expect(marks[0]!.after).toMatchObject({
        marks: { [ids.asha!]: { marks: 91, absent: false } },
      });
    });

    it('shows staff the report card with drafts marked', async () => {
      const card = await as('teacher')
        .get(`/exams/report-cards/${ids.asha}`)
        .expect(200);
      expect(card.body.exams[0]).toMatchObject({
        name: 'Term 1',
        published: false,
      });
      await as('teacher').get(`/exams/report-cards/${ids.zoya}`).expect(403);
      await as('parent').get(`/exams/report-cards/${ids.asha}`).expect(403);
    });
  });

  describe("students' and parents' own view", () => {
    it('lets the front office give a student their own sign-in', async () => {
      await as('teacher')
        .post(`/students/${ids.asha}/sign-in`)
        .send({ phoneNumber: STUDENT })
        .expect(403);
      await as('front')
        .post(`/students/${ids.asha}/sign-in`)
        .send({ phoneNumber: PARENT })
        .expect(409);
      await as('front')
        .post(`/students/${ids.asha}/sign-in`)
        .send({ phoneNumber: STUDENT })
        .expect(201);
      await as('front')
        .post(`/students/${ids.kabir}/sign-in`)
        .send({ phoneNumber: STUDENT })
        .expect(409);
      const profile = await as('front')
        .get(`/students/${ids.asha}`)
        .expect(200);
      expect(profile.body.signIn).toEqual({ phoneNumber: STUDENT });
      cookies.student = await signInWithPhone(app, otp, STUDENT);
    });

    it('shows a student only their own record', async () => {
      const mine = await as('student').get('/my/students').expect(200);
      expect(mine.body).toEqual([
        expect.objectContaining({
          studentId: ids.asha,
          className: 'Class 1 A',
        }),
      ]);
      const tt = await as('student')
        .get(`/my/students/${ids.asha}/timetable`)
        .expect(200);
      expect(tt.body.slots).toHaveLength(2);
      await as('student')
        .get(`/my/students/${ids.kabir}/timetable`)
        .expect(404);
      await as('student').get(`/attendance/sections/${s.sectionA}`).expect(403);
      await as('student').get(`/students/${ids.kabir}`).expect(403);
    });

    it("shows a parent their child's attendance by month", async () => {
      const children = await as('parent').get('/my/students').expect(200);
      expect(
        children.body.map((c: { studentId: string }) => c.studentId),
      ).toEqual([ids.asha]);
      const month = today.slice(0, 7);
      const res = await as('parent')
        .get(`/my/students/${ids.asha}/attendance?month=${month}`)
        .expect(200);
      expect(res.body.days).toEqual(
        expect.arrayContaining([
          { date: today, status: 'present', remark: null },
        ]),
      );
      expect(res.body.yearTally).toMatchObject({
        workingDays: 2,
        attendedDays: 1,
      });
      await as('parent')
        .get(`/my/students/${ids.kabir}/attendance`)
        .expect(404);
      await as('parent')
        .get(`/my/students/${ids.asha}/attendance?month=2026-13`)
        .expect(400);
      // Staff do not use the family routes to read any student.
      await as('admin').get(`/my/students/${ids.asha}/attendance`).expect(404);
    });
  });
});
