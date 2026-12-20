import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Inject,
  NotFoundException,
  Param,
  Put,
  Req,
} from '@nestjs/common';
import {
  MODULES,
  SETTINGS_SECTIONS,
  type SchoolSettings,
  type SchoolSettingsResponse,
  type SettingsSection,
} from '@school/types';
import {
  settingsSectionSchemas,
  updateAdministrationSchema,
  updateModulesSchema,
} from '@school/validation';
import { AuditService } from '../audit/audit.service.js';
import { CurrentSchool, SchoolRoute } from '../common/decorators.js';
import type { AppRequest, SchoolContext } from '../common/request-context.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../database/prisma.service.js';
import { readSchoolSettings } from './read-settings.js';

const COLUMN: Record<
  SettingsSection,
  'frontOffice' | 'administration' | 'academics'
> = {
  frontOffice: 'frontOffice',
  administration: 'administration',
  academics: 'academics',
};

/**
 * The current school's policy, in three sections: Front office,
 * Administration and Academics (ADR-008). A change applies only to this
 * school. Principals and school admins edit; the super admin edits any school.
 */
@Controller('school')
export class SettingsController {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  @Get('settings')
  @SchoolRoute('school.settings.read')
  async get(
    @CurrentSchool() ctx: SchoolContext,
  ): Promise<SchoolSettingsResponse> {
    return this.view(ctx);
  }

  @Put('settings/:section')
  @SchoolRoute('school.policy.manage')
  async update(
    @CurrentSchool() ctx: SchoolContext,
    @Req() request: AppRequest,
    @Param('section') section: string,
    @Body() body: unknown,
  ): Promise<SchoolSettingsResponse> {
    if (!(SETTINGS_SECTIONS as readonly string[]).includes(section)) {
      throw new NotFoundException('No such settings section');
    }
    const key = section as SettingsSection;
    const schema =
      key === 'administration'
        ? updateAdministrationSchema
        : settingsSectionSchemas[key];
    const parsed = schema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.issues);
    const { schoolName, ...value } = parsed.data as Record<string, unknown> & {
      schoolName?: string;
    };

    const before = await readSchoolSettings(ctx.db, ctx.school.id);
    const json = value as Prisma.InputJsonValue;
    await ctx.db.schoolSetting.upsert({
      where: { schoolId: ctx.school.id },
      create: {
        schoolId: ctx.school.id,
        [COLUMN[key]]: json,
        updatedById: ctx.userId,
      },
      update: { [COLUMN[key]]: json, updatedById: ctx.userId },
    });

    let renamed: { before: string; after: string } | null = null;
    if (schoolName && schoolName !== ctx.school.name) {
      // schools is not a tenant table; the id comes from the guard.
      await this.prisma.school.update({
        where: { id: ctx.school.id },
        data: { name: schoolName },
      });
      renamed = { before: ctx.school.name, after: schoolName };
      ctx.school.name = schoolName;
    }

    await this.audit.record(ctx.db, request, {
      action: 'school.settings.updated',
      entityType: 'school_settings',
      entityId: ctx.school.id,
      before: {
        section: key,
        value: before[key] as unknown as Prisma.InputJsonValue,
        ...(renamed ? { schoolName: renamed.before } : {}),
      },
      after: {
        section: key,
        value: json,
        ...(renamed ? { schoolName: renamed.after } : {}),
      },
    });
    return this.view(ctx);
  }

  /** Switches the school's modules on or off. */
  @Put('modules')
  @SchoolRoute('school.modules.manage')
  async updateModules(
    @CurrentSchool() ctx: SchoolContext,
    @Req() request: AppRequest,
    @Body() body: unknown,
  ): Promise<SchoolSettingsResponse> {
    const parsed = updateModulesSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.issues);
    const built = new Set<string>(
      MODULES.filter((m) => m.built).map((m) => m.key),
    );
    for (const m of parsed.data.modules) {
      if (!built.has(m.key)) {
        throw new BadRequestException(`Unknown module: ${m.key}`);
      }
    }
    const before = await this.moduleStates(ctx);
    for (const m of parsed.data.modules) {
      await ctx.db.schoolModule.upsert({
        where: {
          schoolId_moduleKey: { schoolId: ctx.school.id, moduleKey: m.key },
        },
        create: {
          schoolId: ctx.school.id,
          moduleKey: m.key,
          enabled: m.enabled,
        },
        update: { enabled: m.enabled },
      });
    }
    await this.audit.record(ctx.db, request, {
      action: 'school.modules.updated',
      entityType: 'school',
      entityId: ctx.school.id,
      before: before.map((m) => ({ key: m.key, enabled: m.enabled })),
      after: parsed.data.modules,
    });
    return this.view(ctx);
  }

  private async moduleStates(ctx: SchoolContext) {
    const rows = await ctx.db.schoolModule.findMany({
      select: { moduleKey: true, enabled: true },
    });
    const enabled = new Map(rows.map((r) => [r.moduleKey, r.enabled]));
    return MODULES.filter((m) => m.built).map((m) => ({
      key: m.key,
      label: m.label,
      enabled: enabled.get(m.key) ?? false,
    }));
  }

  private async view(ctx: SchoolContext): Promise<SchoolSettingsResponse> {
    const [row, modules] = await Promise.all([
      ctx.db.schoolSetting.findUnique({
        where: { schoolId: ctx.school.id },
        select: { updatedAt: true },
      }),
      this.moduleStates(ctx),
    ]);
    const settings: SchoolSettings = await readSchoolSettings(
      ctx.db,
      ctx.school.id,
    );
    return {
      school: ctx.school,
      settings,
      modules,
      updatedAt: row?.updatedAt.toISOString() ?? null,
    };
  }
}
