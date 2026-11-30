import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { OrderSource, OrderStatus } from '@skydrop/db';
import {
  IsEnum,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  Max,
  IsUUID,
  MaxLength,
  Matches,
  Min,
} from 'class-validator';

export class ListOrdersQueryDto {
  @ApiProperty({ required: false, enum: OrderStatus })
  @IsOptional()
  @IsEnum(OrderStatus)
  status?: OrderStatus;

  @ApiProperty({ required: false, enum: OrderSource })
  @IsOptional()
  @IsEnum(OrderSource)
  source?: OrderSource;

  @ApiProperty({
    required: false,
    description:
      'Matches orderNumber / sellerOrderRef / recipient name / phone / AWB waybill number.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  search?: string;

  // Owner, 2026-11-30: every order list filters by who carries the parcel.
  // Any courier code (`delhivery`, `shiprocket`, …) or `manual` for a
  // parcel placed by hand. Matched on the LIVE shipment only — a retired
  // (superseded) attempt with another courier does not count.
  @ApiProperty({
    required: false,
    example: 'manual',
    description:
      "Courier on the order's live parcel: a courier code such as delhivery or shiprocket, or manual.",
  })
  @IsOptional()
  @Matches(/^(?:[a-z][a-z0-9_]{1,39})?$/)
  courier?: string;

  @ApiPropertyOptional({ description: 'Narrow to one shopfront' })
  @IsOptional()
  @IsUUID('7')
  storeId?: string;

  @ApiProperty({ required: false, description: 'ISO instant — orders placed at or after this.' })
  @IsOptional()
  @IsISO8601()
  placedFrom?: string;

  @ApiProperty({ required: false, description: 'ISO instant — orders placed at or before this.' })
  @IsOptional()
  @IsISO8601()
  placedTo?: string;

  @ApiProperty({ required: false, default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  // Owner, 2026-11-21: list screens offer 25–500 rows per page. The server
  // keeps 1 as the floor (dashboard widgets ask for a handful).
  @ApiProperty({ required: false, default: 20, minimum: 1, maximum: 500 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  pageSize?: number;
}
