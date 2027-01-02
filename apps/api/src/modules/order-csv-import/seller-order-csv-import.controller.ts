import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ActorType } from '@skydrop/db';
import type { Response } from 'express';
import { CurrentSeller } from '../../common/decorators/current-seller.decorator';
import { SellerAuthAllowSuspended } from '../../common/decorators/seller-auth-allow-suspended.decorator';
import { SellerJwtGuard } from '../../common/guards/seller-jwt.guard';
import { ThrottleKey } from '../../common/throttler/throttle-key.decorator';
import type { AuthenticatedSeller } from '../../common/types/request';
import {
  ListOrderCsvUploadsQueryDto,
  PresignOrderCsvDto,
  PreviewOrderCsvDto,
  ProcessOrderCsvDto,
} from './dto/order-csv-import.dto';
import {
  OrderCsvImportService,
  type BulkOrderUploadView,
  type CsvPresignResult,
  type OrderCsvPreviewResult,
} from './services/order-csv-import.service';
import { UatFieldsService } from '../uat-settings/services/uat-fields.service';
import { buildOrderColumnGuide } from './order-csv-column-guide';
import { ORDER_CSV_REQUIRED_FIELDS } from './order-csv-fields';
import { XLSX_CONTENT_TYPE } from './order-xlsx';
import { templateColumns } from './services/order-csv-import.service';
import type { CsvColumnGuide } from '../../common/text/csv-column-guide';
import { RequireSellerPermissions } from '../../common/auth/require-seller-permissions.decorator';

@ApiTags('seller-order-csv-import')
@ApiBearerAuth('seller-jwt')
@UseGuards(SellerJwtGuard)
@ThrottleKey('auth-user')
@RequireSellerPermissions('orders.import')
@Controller('seller/order-imports')
export class SellerOrderCsvImportController {
  constructor(
    private readonly svc: OrderCsvImportService,
    private readonly uat: UatFieldsService,
  ) {}

  @Get('template/columns')
  @SellerAuthAllowSuspended()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Which template columns are required (per row / per order) or optional',
  })
  async columns(@CurrentSeller() seller: AuthenticatedSeller): Promise<CsvColumnGuide> {
    return buildOrderColumnGuide(
      templateColumns(await this.svc.courierColumnFor(seller.id)),
      ORDER_CSV_REQUIRED_FIELDS,
      await this.uat.all(),
    );
  }

  @Get('template')
  @SellerAuthAllowSuspended()
  @HttpCode(HttpStatus.OK)
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="skydrop-order-import-template.csv"')
  @ApiOperation({ summary: 'Download the canonical order CSV template' })
  async template(
    @CurrentSeller() seller: AuthenticatedSeller,
    @Res() res: Response,
  ): Promise<void> {
    res.send(this.svc.buildTemplate(await this.svc.courierColumnFor(seller.id)));
  }

  @Get('template/xlsx')
  @SellerAuthAllowSuspended()
  @HttpCode(HttpStatus.OK)
  @Header('Content-Type', XLSX_CONTENT_TYPE)
  @Header('Content-Disposition', 'attachment; filename="skydrop-order-import-template.xlsx"')
  @ApiOperation({
    summary: 'Download the order template as .xlsx (phone column formatted as Text)',
  })
  async templateXlsx(
    @CurrentSeller() seller: AuthenticatedSeller,
    @Res() res: Response,
  ): Promise<void> {
    res.send(await this.svc.buildTemplateXlsx(await this.svc.courierColumnFor(seller.id)));
  }

  @Post('presign')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Get a presigned PUT URL to upload an order CSV' })
  presign(
    @Body() body: PresignOrderCsvDto,
    @CurrentSeller() seller: AuthenticatedSeller,
  ): Promise<CsvPresignResult> {
    return this.svc.presign(seller.id, body);
  }

  @Post('preview')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Preview an uploaded order CSV: headers, sample rows, mapping, gaps' })
  preview(
    @Body() body: PreviewOrderCsvDto,
    @CurrentSeller() seller: AuthenticatedSeller,
  ): Promise<OrderCsvPreviewResult> {
    return this.svc.preview(seller.id, body);
  }

  @Post('process')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({
    summary: 'Create the import job + enqueue the worker',
    description:
      'Refuses with IMPORT_OVERSELLS_HELD_STOCK when the client holds stock at placement and ' +
      'the file orders more than they have. `switchToConfirmationHold: true` is the answer to ' +
      'that refusal and needs holds.manage.',
  })
  process(
    @Body() body: ProcessOrderCsvDto,
    @CurrentSeller() seller: AuthenticatedSeller,
  ): Promise<BulkOrderUploadView> {
    /*
      Importing is `orders.import`; CHANGING a client's stock-hold setting
      is `holds.manage` — the same permission the early-reservation
      decisions sit behind. The class-level decorator cannot express "both"
      (its several keys mean ANY of them), and a handler-level decorator
      OVERRIDES rather than adds, so declaring `holds.manage` here would
      let somebody who cannot import orders import orders. Hence the
      explicit check: the extra right is demanded only of the request that
      exercises it.

      FE-2: the console does NOT hide the button over this. It sends the
      answer, and this refusal is what it shows.
    */
    if (body.switchToConfirmationHold === true && !seller.permissions.includes('holds.manage')) {
      throw new ForbiddenException({
        code: 'INSUFFICIENT_PERMISSION',
        message:
          'Switching “Book Stock At Order Placement” off needs: holds.manage. Ask someone on ' +
          'your team who holds it, or reduce the quantities in the file and upload it again.',
      });
    }
    return this.svc.createAndEnqueue(seller.id, body, {
      type: ActorType.SELLER,
      sellerId: seller.id,
    });
  }

  @Get()
  @SellerAuthAllowSuspended()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "List the seller's order CSV import jobs" })
  list(
    @CurrentSeller() seller: AuthenticatedSeller,
    @Query() query: ListOrderCsvUploadsQueryDto,
  ): Promise<{ items: BulkOrderUploadView[]; total: number; page: number; pageSize: number }> {
    return this.svc.listUploads(seller.id, query.page ?? 1, query.pageSize ?? 20);
  }

  @Get(':id')
  @SellerAuthAllowSuspended()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Get an order CSV import job status + metrics' })
  getById(
    @Param('id', new ParseUUIDPipe({ version: '7' })) id: string,
    @CurrentSeller() seller: AuthenticatedSeller,
  ): Promise<BulkOrderUploadView> {
    return this.svc.getUpload(seller.id, id);
  }

  @Get(':id/error-report')
  @SellerAuthAllowSuspended()
  @ApiOperation({ summary: 'Download the error-report CSV for a partially-failed import' })
  async errorReport(
    @Param('id', new ParseUUIDPipe({ version: '7' })) id: string,
    @CurrentSeller() seller: AuthenticatedSeller,
    @Res() res: Response,
    @Query('format') format?: string,
  ): Promise<void> {
    const { buffer, fileName, contentType } = await this.svc.getErrorReport(
      seller.id,
      id,
      format === 'xlsx' ? 'xlsx' : 'csv',
    );
    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.send(buffer);
  }
}
