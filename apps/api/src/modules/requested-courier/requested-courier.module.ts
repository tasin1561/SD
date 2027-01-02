import { Module } from '@nestjs/common';
import { SettingsModule } from '../settings/settings.module';
import { RequestedCourierService } from './requested-courier.service';

/** The courier a client asks for on an order. R3 primitive: no order import. */
@Module({
  imports: [SettingsModule],
  providers: [RequestedCourierService],
  exports: [RequestedCourierService],
})
export class RequestedCourierModule {}
