import {
  createParamDecorator,
  ExecutionContext,
  SetMetadata,
} from '@nestjs/common';
import { UserRole } from '../enums';
import { JwtPayload } from '../interfaces';

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): JwtPayload => {
    const request = ctx.switchToHttp().getRequest();
    return request.user;
  },
);

export const Roles = (...roles: UserRole[]) => SetMetadata('roles', roles);

export const Public = () => SetMetadata('isPublic', true);

export const ApiVersion = (version: string) =>
  SetMetadata('apiVersion', version);
