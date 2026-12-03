import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsString,
  IsUUID,
  Length,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

/** One click packs or hands over at most this many parcels. */
export const WAREHOUSE_BULK_MAX = 200;

class WarehouseBulkBaseDto {
  @ApiProperty({ type: [String], minItems: 1, maxItems: WAREHOUSE_BULK_MAX })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(WAREHOUSE_BULK_MAX)
  @IsUUID('7', { each: true })
  readonly shipmentIds!: string[];

  @ApiProperty({
    description:
      'A fresh random value per click (e.g. a UUID). Sending the same value again returns the first result instead of running twice.',
  })
  @IsString()
  @Length(8, 100)
  readonly idempotencyKey!: string;
}

export class WarehouseBulkPackDto extends WarehouseBulkBaseDto {
  /**
   * Why these parcels are going out without their contents scanned. The
   * same rule as the single-parcel force-complete: long enough to be a
   * sentence, because the audit row is the only record anyone chose this.
   */
  @ApiProperty({ minLength: 20, maxLength: 500 })
  // Trimmed BEFORE the length check: twenty spaces and "ok" is not a reason.
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(20)
  @MaxLength(500)
  readonly reason!: string;
}

export class WarehouseBulkHandoverDto extends WarehouseBulkBaseDto {
  /** The courier whose van took them. A parcel for any other courier is skipped. */
  @ApiProperty({ example: 'delhivery', description: 'delhivery, shiprocket, manual, …' })
  @IsString()
  @Matches(/^[a-z][a-z0-9_]{1,39}$/)
  readonly courierCode!: string;
}
