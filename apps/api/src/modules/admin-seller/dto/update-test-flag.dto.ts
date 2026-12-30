import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';

export class UpdateSellerTestFlagDto {
  @ApiProperty({
    description:
      'True marks the client as a test account: hidden from every admin client list and picker. Nothing is deleted and the client can still sign in.',
  })
  @IsBoolean()
  isTest!: boolean;
}
