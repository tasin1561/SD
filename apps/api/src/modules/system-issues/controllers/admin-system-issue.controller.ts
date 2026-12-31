import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  NotFoundException,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { CurrentStaff } from '../../../common/decorators/current-staff.decorator';
import { StaffJwtGuard } from '../../../common/guards/staff-jwt.guard';
import { RequirePermissions } from '../../../common/auth/require-permissions.decorator';
import type { AuthenticatedStaff } from '../../../common/types/request';
import { SystemIssueNotifier } from '../services/system-issue-notifier.service';
import { AuditLogService } from '../../auth-common/services/audit-log.service';
import { ActorType } from '@skydrop/db';
import { SystemIssueService } from '../services/system-issue.service';
import {
  ISSUE_AUDIENCES,
  RESOLVE_PERMISSION,
  VIEW_PERMISSION,
  type IssueAudience,
} from '../services/issue-audience';

/** `?audience=` as sent; anything else means "every list you may see". */
function parseAudience(raw: string | undefined): IssueAudience | undefined {
  const up = raw?.toUpperCase();
  return ISSUE_AUDIENCES.find((a) => a === up);
}

function refuse(staff: AuthenticatedStaff, key: string): ForbiddenException {
  return new ForbiddenException({
    code: 'INSUFFICIENT_PERMISSION',
    message: `${staff.roleNames.join(', ') || 'This account'} does not hold: ${key}`,
  });
}

export class ResolveIssueDto {
  @IsString()
  @MinLength(5)
  @MaxLength(2000)
  note!: string;
}

export class AcknowledgeIssueDto {
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string;
}

/**
 * Everything the system cannot fix by itself — as TWO lists since
 * 2026-12-03: "Needs a person" (operations and money) and "System
 * issues" (code and configuration), split by who acts and decided per
 * row by `issueAudience`.
 *
 * Each list has its own keys (`issues.operations.*`, `issues.system.*`),
 * so either can be granted without the other. The route gates admit
 * EITHER key; the handler then checks the one that matches the row or
 * the list asked for. An id is not a permission: someone who may close
 * operations issues cannot close a system issue by sending its id.
 */
@ApiTags('admin-system-issues')
@ApiBearerAuth()
@Controller('admin/system-issues')
@UseGuards(StaffJwtGuard)
export class AdminSystemIssueController {
  constructor(
    private readonly svc: SystemIssueService,
    private readonly notifier: SystemIssueNotifier,
    private readonly audit: AuditLogService,
  ) {}

  @Get()
  @RequirePermissions('issues.operations.view', 'issues.system.view')
  @ApiOperation({
    summary:
      'Open issues, worst first. audience=OPERATIONS or SYSTEM for one list; without it, every list the caller may see. includeResolved=true for the history.',
  })
  async list(
    @CurrentStaff() staff: AuthenticatedStaff,
    @Query('includeResolved') includeResolved?: string,
    @Query('audience') audienceRaw?: string,
  ): ReturnType<SystemIssueService['list']> {
    const history = includeResolved === 'true';
    const audience = parseAudience(audienceRaw);
    if (audience !== undefined) {
      if (!staff.permissions.includes(VIEW_PERMISSION[audience])) {
        throw refuse(staff, VIEW_PERMISSION[audience]);
      }
      return this.svc.list({ includeResolved: history, audience });
    }
    // No list named: only the rows of the lists this person may see.
    const all = await this.svc.list({ includeResolved: history });
    return all.filter((r) => staff.permissions.includes(VIEW_PERMISSION[r.audience]));
  }

  @Post('announce-unnotified')
  @RequirePermissions('system.settings.manage')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Tell people about open issues nobody was ever told about. Safe to re-run — the dedup key is the issue, so a second run announces nothing.',
  })
  async announceUnnotified(
    @CurrentStaff() staff: AuthenticatedStaff,
  ): Promise<{ open: number; announced: number; alreadyAnnounced: number }> {
    const result = await this.notifier.announceUnnotified();
    // Audited because it reaches real people. MEDIUM rather than HIGH:
    // it is a catch-up on notifications that should already have gone,
    // not a new thing being said.
    await this.audit.log({
      actorType: ActorType.STAFF,
      actorId: staff.id,
      action: 'system_issue.announced_unnotified',
      entityType: 'system_issue',
      entityId: staff.id,
      severity: 'MEDIUM',
      metadata: { ...result },
    });
    return result;
  }

  @Post(':id/force-close')
  @RequirePermissions('issues.force_close')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Super admin: close this one issue without solving it. Other issues, a changed figure or a later recurrence open as usual.',
  })
  async forceClose(
    @Param('id', new ParseUUIDPipe({ version: '7' })) id: string,
    @Body() body: ResolveIssueDto,
    @CurrentStaff() staff: AuthenticatedStaff,
  ): Promise<{ closed: true }> {
    const { title } = await this.svc.forceClose(id, staff.id, body.note);
    await this.audit.log({
      actorType: ActorType.STAFF,
      actorId: staff.id,
      action: 'system_issue.force_closed',
      entityType: 'system_issue',
      entityId: id,
      severity: 'HIGH',
      metadata: { note: body.note, title },
    });
    return { closed: true };
  }

  @Post(':id/acknowledge')
  @RequirePermissions('issues.operations.view', 'issues.system.view')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Record that somebody is on it. Does NOT close it — only the problem going away does.',
  })
  async acknowledge(
    @Param('id', new ParseUUIDPipe({ version: '7' })) id: string,
    @CurrentStaff() staff: AuthenticatedStaff,
  ): ReturnType<SystemIssueService['acknowledge']> {
    await this.mayAct(id, staff, VIEW_PERMISSION);
    return this.svc.acknowledge(id, staff.id);
  }

  @Post(':id/resolve')
  @RequirePermissions('issues.operations.resolve', 'issues.system.resolve')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Close it, with a note saying what was done.' })
  async resolve(
    @Param('id', new ParseUUIDPipe({ version: '7' })) id: string,
    @Body() body: ResolveIssueDto,
    @CurrentStaff() staff: AuthenticatedStaff,
  ): ReturnType<SystemIssueService['resolve']> {
    await this.mayAct(id, staff, RESOLVE_PERMISSION);
    return this.svc.resolve(id, staff.id, body.note);
  }

  /** The key for THIS issue's list, held — or refused, by name. */
  private async mayAct(
    id: string,
    staff: AuthenticatedStaff,
    keys: Readonly<Record<IssueAudience, string>>,
  ): Promise<void> {
    const audience = await this.svc.audienceOf(id);
    if (audience === null) {
      throw new NotFoundException({ code: 'SYSTEM_ISSUE_NOT_FOUND', message: 'No such issue' });
    }
    if (!staff.permissions.includes(keys[audience])) throw refuse(staff, keys[audience]);
  }
}
