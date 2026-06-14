import { UserRole } from '../enums';

export interface JwtPayload {
  sub: string;
  email?: string;
  phone?: string;
  role: UserRole;
  iat?: number;
  exp?: number;
}

export interface GeoPoint {
  lat: number;
  lng: number;
  address?: string;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: PaginationMeta;
}

export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  message?: string;
  errors?: string[];
  meta?: Record<string, any>;
}

export interface RequestWithUser extends Request {
  user: JwtPayload;
}
