import {
  Controller, Post, Get, Body, Param, Query, UseGuards, Delete, HttpCode, HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { RoutesService } from './routes.service';
import { PlanRouteDto, RouteQueryDto } from './dto/route.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser, Public } from '../../common/decorators';
import { JwtPayload } from '../../common/interfaces';

@ApiTags('Route Planning')
@Controller('routes')
export class RoutesController {
  constructor(private readonly routesService: RoutesService) {}

  @Post('plan')
  @ApiOperation({ summary: 'Plan multi-modal routes (returns 5 options: Fastest, Cheapest, Greenest, Safest, Comfortable)' })
  @ApiResponse({ status: 200, description: 'Route options returned' })
  planRoute(@Body() dto: PlanRouteDto, @Query('userId') userId?: string) {
    return this.routesService.planRoute(dto, userId);
  }

  @Get('recent')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get recent routes for authenticated user' })
  getRecent(@CurrentUser() user: JwtPayload, @Query() query: RouteQueryDto) {
    return this.routesService.getRecentRoutes(user.sub, query.limit);
  }

  @Get('favorites')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get saved favorite routes' })
  getFavorites(@CurrentUser() user: JwtPayload) {
    return this.routesService.getFavorites(user.sub);
  }

  @Delete('history')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Clear route history' })
  clearHistory(@CurrentUser() user: JwtPayload) {
    return { message: 'History cleared' };
  }
}
