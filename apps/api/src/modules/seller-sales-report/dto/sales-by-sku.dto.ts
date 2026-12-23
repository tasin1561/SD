import { ApiProperty } from '@nestjs/swagger';
import { IsDateString } from 'class-validator';

export class SalesBySkuQueryDto {
  @ApiProperty({ description: 'Inclusive start (ISO 8601)' })
  @IsDateString()
  from!: string;

  @ApiProperty({ description: 'Inclusive end (ISO 8601)' })
  @IsDateString()
  to!: string;
}
