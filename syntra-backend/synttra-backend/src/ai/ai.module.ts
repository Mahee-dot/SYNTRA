import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import {
  RouteOptimizerService,
  AiSafetyScorerService,
  AiEtaPredictorService,
  DemandPredictorService,
  PersonalizationService,
} from './ai.service';

@Module({
  imports: [HttpModule],
  providers: [
    RouteOptimizerService,
    AiSafetyScorerService,
    AiEtaPredictorService,
    DemandPredictorService,
    PersonalizationService,
  ],
  exports: [
    RouteOptimizerService,
    AiSafetyScorerService,
    AiEtaPredictorService,
    DemandPredictorService,
    PersonalizationService,
  ],
})
export class AiModule {}
