import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseEnumPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SellerOnboardingStep, type SellerStatus } from '@skydrop/db';
import { CurrentStaff } from '../../common/decorators/current-staff.decorator';
import { ClientInfo, type ClientInfoPayload } from '../../common/decorators/client-info.decorator';
import { StaffJwtGuard } from '../../common/guards/staff-jwt.guard';
import { ThrottleKey } from '../../common/throttler/throttle-key.decorator';
import type { AuthenticatedStaff } from '../../common/types/request';
import { ListSellersQueryDto } from './dto/list-sellers.dto';
import { UpdateSellerIdentityDto } from './dto/update-seller-identity.dto';
import { UpdateSellerInitialsDto } from './dto/update-initials.dto';
import { UpdateSellerTestFlagDto } from './dto/update-test-flag.dto';
import { UpdateSellerStatusDto } from './dto/update-status.dto';
import { CreateSellerNoteDto, ListSellerNotesQueryDto, UpdateSellerNoteDto } from './dto/note.dto';
import { OnboardingStepOverrideDto } from './dto/onboarding-override.dto';
import {
  AdminSellerService,
  type SellerDetailView,
  type SellerListResponse,
  type SellerNoteView,
} from './services/admin-seller.service';
import type { OnboardingProgressView } from '../seller-onboarding/services/seller-onboarding.service';
import { RequirePermissions } from '../../common/auth/require-permissions.decorator';

/**
 * Admin endpoints — every method requires a valid staff JWT.
 *
 * Every handler is permission-gated: the class requires `sellers.view`
 * and each write names its own key — `sellers.approve`,
 * `sellers.suspend`, `sellers.bank_account.reveal`,
 * `sellers.notes.manage`. Fixed roles are NOT how this is decided; a
 * role is a set of permissions an admin shapes (RBAC-1), so reading
 * the decorator is the only way to know who may call a handler.
 */
@ApiTags('admin-sellers')
@ApiBearerAuth('staff-jwt')
@UseGuards(StaffJwtGuard)
@ThrottleKey('auth-user')
@RequirePermissions('sellers.view')
@Controller('admin/sellers')
export class AdminSellerController {
  constructor(private readonly svc: AdminSellerService) {}

  @Get()
  @ApiOperation({ summary: 'Paginated list of sellers with filters' })
  list(@Query() query: ListSellersQueryDto): Promise<SellerListResponse> {
    return this.svc.list(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Full seller detail incl. addresses, onboarding, recent audit, notes' })
  getDetail(
    @Param('id', new ParseUUIDPipe({ version: '7' })) id: string,
  ): Promise<SellerDetailView> {
    return this.svc.getDetail(id);
  }

  @Patch(':id/status')
  // `sellers.suspend` ALONE, and `sellers.approve` is deliberately gone.
  //
  // `@RequirePermissions(a, b)` is OR, so listing the two meant the
  // non-dangerous onboarding key was sufficient for an act the catalogue
  // describes under the dangerous one: this route's entire reachable
  // behaviour is APPROVED→SUSPENDED and SUSPENDED→APPROVED (the service
  // 400s anything else, and each transition refuses any other `from`),
  // and suspending revokes EVERY session of EVERY user at that company
  // in the same transaction while reapprove undoes a compliance hold.
  //
  // `sellers.approve` has no legitimate use here at all: registration is
  // invite-only and auto-approves, so there is no admin PENDING→APPROVED
  // route for that key to serve. Its real surface is the onboarding
  // handlers below (`:id/initials`, `:id/identity`, the step override).
  //
  // This takes nothing from anybody today — both seeded roles that hold
  // `sellers.approve` also hold `sellers.suspend` — it closes the gap a
  // custom "Onboarding" role would open the moment somebody granted the
  // obvious three keys, which is what the roles screen is for. Same
  // shape, and same reasoning, as `assert-may-grant-role.ts`.
  @RequirePermissions('sellers.suspend')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Suspend or reapprove a seller (delegates to SellerAccountStatusService)',
  })
  updateStatus(
    @Param('id', new ParseUUIDPipe({ version: '7' })) id: string,
    @Body() body: UpdateSellerStatusDto,
    @CurrentStaff() staff: AuthenticatedStaff,
    @ClientInfo() ctx: ClientInfoPayload,
  ): Promise<{ sellerId: string; newStatus: SellerStatus }> {
    return this.svc.updateStatus(id, body, staff.id, ctx);
  }

  @Patch(':id/initials')
  @RequirePermissions('sellers.approve')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      "Rename a seller's operations short code. Staff-only by construction — there is no seller-facing equivalent, because a seller renaming their own code would invalidate what is already printed on totes and manifests.",
  })
  updateInitials(
    @Param('id', new ParseUUIDPipe({ version: '7' })) id: string,
    @Body() body: UpdateSellerInitialsDto,
    @CurrentStaff() staff: AuthenticatedStaff,
  ): Promise<{ sellerId: string; initials: string }> {
    return this.svc.updateInitials(id, body.initials, staff.id);
  }

  @Patch(':id/test-client')
  @RequirePermissions('sellers.mark_test')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Super admin: mark or unmark a client as a test account. A test client is hidden from every admin client list and picker; nothing is deleted and it can still sign in.',
  })
  updateTestFlag(
    @Param('id', new ParseUUIDPipe({ version: '7' })) id: string,
    @Body() body: UpdateSellerTestFlagDto,
    @CurrentStaff() staff: AuthenticatedStaff,
  ): Promise<{ sellerId: string; isTest: boolean }> {
    return this.svc.updateTestFlag(id, body.isTest, staff.id);
  }

  @Patch(':id/identity')
  @RequirePermissions('sellers.approve')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Correct the company name or phone this seller was approved on. The seller cannot change either themselves — an approved identity quietly becoming a different one is the thing that prevents — so this is the only route, and it requires a reason that is kept on the audit row.',
  })
  updateIdentity(
    @Param('id', new ParseUUIDPipe({ version: '7' })) id: string,
    @Body() body: UpdateSellerIdentityDto,
    @CurrentStaff() staff: AuthenticatedStaff,
  ): Promise<{ sellerId: string; companyName: string; phone: string }> {
    return this.svc.updateIdentity(
      id,
      {
        ...(body.companyName === undefined ? {} : { companyName: body.companyName }),
        ...(body.phone === undefined ? {} : { phone: body.phone }),
        reason: body.reason,
      },
      staff.id,
    );
  }

  @Post(':id/bank-account/reveal')
  @RequirePermissions('sellers.bank_account.reveal')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Decrypt + return the seller bank account number (HIGH audit; SUPER_ADMIN + FINANCE only)',
  })
  revealBankAccount(
    @Param('id', new ParseUUIDPipe({ version: '7' })) id: string,
    @Body() body: { reason?: string },
    @CurrentStaff() staff: AuthenticatedStaff,
    @ClientInfo() ctx: ClientInfoPayload,
  ): Promise<{ accountNumber: string | null }> {
    return this.svc.revealBankAccount(id, { staffId: staff.id }, ctx, body?.reason);
  }

  @Get(':id/notes')
  @ApiOperation({ summary: 'Paginated notes for a seller (optional category filter)' })
  listNotes(
    @Param('id', new ParseUUIDPipe({ version: '7' })) id: string,
    @Query() query: ListSellerNotesQueryDto,
  ): Promise<{ items: SellerNoteView[]; total: number; page: number; pageSize: number }> {
    return this.svc.listNotes(id, query);
  }

  @Post(':id/notes')
  @RequirePermissions('sellers.notes.manage')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a note on a seller' })
  createNote(
    @Param('id', new ParseUUIDPipe({ version: '7' })) id: string,
    @Body() body: CreateSellerNoteDto,
    @CurrentStaff() staff: AuthenticatedStaff,
    @ClientInfo() ctx: ClientInfoPayload,
  ): Promise<SellerNoteView> {
    return this.svc.createNote(id, body, staff.id, ctx);
  }

  @Patch(':id/notes/:noteId')
  @RequirePermissions('sellers.notes.manage')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Update a note (any staff can edit per RBAC debt)' })
  updateNote(
    @Param('id', new ParseUUIDPipe({ version: '7' })) id: string,
    @Param('noteId', new ParseUUIDPipe({ version: '7' })) noteId: string,
    @Body() body: UpdateSellerNoteDto,
    @CurrentStaff() staff: AuthenticatedStaff,
    @ClientInfo() ctx: ClientInfoPayload,
  ): Promise<SellerNoteView> {
    return this.svc.updateNote(id, noteId, body, staff.id, ctx);
  }

  @Delete(':id/notes/:noteId')
  @RequirePermissions('sellers.notes.manage')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Soft-delete a note' })
  async deleteNote(
    @Param('id', new ParseUUIDPipe({ version: '7' })) id: string,
    @Param('noteId', new ParseUUIDPipe({ version: '7' })) noteId: string,
    @CurrentStaff() staff: AuthenticatedStaff,
    @ClientInfo() ctx: ClientInfoPayload,
  ): Promise<void> {
    await this.svc.deleteNote(id, noteId, staff.id, ctx);
  }

  @Get(':id/onboarding')
  @ApiOperation({ summary: 'Detailed onboarding progress + who completed each step' })
  getOnboarding(
    @Param('id', new ParseUUIDPipe({ version: '7' })) id: string,
  ): Promise<OnboardingProgressView> {
    return this.svc.getOnboarding(id);
  }

  @Post(':id/onboarding/:stepCode/override')
  @RequirePermissions('sellers.approve')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Admin marks an onboarding step complete; captures reason in audit' })
  overrideStep(
    @Param('id', new ParseUUIDPipe({ version: '7' })) id: string,
    @Param('stepCode', new ParseEnumPipe(SellerOnboardingStep))
    stepCode: SellerOnboardingStep,
    @Body() body: OnboardingStepOverrideDto,
    @CurrentStaff() staff: AuthenticatedStaff,
    @ClientInfo() ctx: ClientInfoPayload,
  ): Promise<OnboardingProgressView> {
    return this.svc.overrideOnboardingStep(id, stepCode, body, staff.id, ctx);
  }
}
