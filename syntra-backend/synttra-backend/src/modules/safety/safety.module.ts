import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SafetyService } from './safety.service';
import { SafetyController } from './safety.controller';
import { SosEvent, EmergencyContact, SafetyReport, SafetyZone } from './entities/safety.entity';

@Module({
  imports: [TypeOrmModule.forFeature([SosEvent, EmergencyContact, SafetyReport, SafetyZone])],
  controllers: [SafetyController],
  providers: [SafetyService],
  exports: [SafetyService],
})
export class SafetyModule {}
