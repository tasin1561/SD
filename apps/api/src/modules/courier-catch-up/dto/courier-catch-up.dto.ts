import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';

export class CourierCatchUpRunDto {
  @ApiPropertyOptional({ description: 'Orders to move in this call (1–25)', default: 25 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(25)
  readonly limit?: number;
}
