import {
  Controller, Get, Patch, Delete, Body, UseGuards, HttpCode, HttpStatus, Post,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { UsersService, UpdateProfileDto, UpdatePreferencesDto } from './users.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators';
import { JwtPayload } from '../../common/interfaces';
import { IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

class FcmTokenDto {
  @ApiProperty() @IsString() token: string;
}

@ApiTags('Users')
@Controller('users')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('profile')
  @ApiOperation({ summary: 'Get current user profile' })
  getProfile(@CurrentUser() user: JwtPayload) {
    return this.usersService.getProfile(user.sub);
  }

  @Patch('profile')
  @ApiOperation({ summary: 'Update profile (name, avatar)' })
  updateProfile(@CurrentUser() user: JwtPayload, @Body() dto: UpdateProfileDto) {
    return this.usersService.updateProfile(user.sub, dto);
  }

  @Get('preferences')
  @ApiOperation({ summary: 'Get user preferences (language, accessibility, safety mode)' })
  getPreferences(@CurrentUser() user: JwtPayload) {
    return this.usersService.getPreferences(user.sub);
  }

  @Patch('preferences')
  @ApiOperation({ summary: 'Update user preferences' })
  updatePreferences(@CurrentUser() user: JwtPayload, @Body() dto: UpdatePreferencesDto) {
    return this.usersService.updatePreferences(user.sub, dto);
  }

  @Post('fcm-token')
  @ApiOperation({ summary: 'Register FCM push token for this device' })
  @HttpCode(HttpStatus.NO_CONTENT)
  registerFcmToken(@CurrentUser() user: JwtPayload, @Body() dto: FcmTokenDto) {
    return this.usersService.updateFcmToken(user.sub, dto.token);
  }

  @Get('stats')
  @ApiOperation({ summary: 'Get user account stats' })
  getStats(@CurrentUser() user: JwtPayload) {
    return this.usersService.getUserStats(user.sub);
  }

  @Delete('account')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Deactivate account (soft delete)' })
  deactivate(@CurrentUser() user: JwtPayload) {
    return this.usersService.deactivateAccount(user.sub);
  }
}
