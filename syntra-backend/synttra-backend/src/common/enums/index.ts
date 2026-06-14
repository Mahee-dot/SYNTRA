export enum UserRole {
  USER = 'user',
  DRIVER = 'driver',
  ADMIN = 'admin',
  SUPER_ADMIN = 'super_admin',
}

export enum TransportMode {
  METRO = 'metro',
  LOCAL_TRAIN = 'local_train',
  BUS = 'bus',
  CAB = 'cab',
  AUTO_RICKSHAW = 'auto_rickshaw',
  WALKING = 'walking',
  CYCLING = 'cycling',
  FERRY = 'ferry',
  BIKE_TAXI = 'bike_taxi',
}

export enum RouteCategory {
  FASTEST = 'fastest',
  CHEAPEST = 'cheapest',
  GREENEST = 'greenest',
  SAFEST = 'safest',
  MOST_COMFORTABLE = 'most_comfortable',
}

export enum SafetyLevel {
  VERY_SAFE = 'very_safe',
  SAFE = 'safe',
  MODERATE = 'moderate',
  UNSAFE = 'unsafe',
}

export enum JourneyStatus {
  PLANNED = 'planned',
  ACTIVE = 'active',
  PAUSED = 'paused',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
  REROUTED = 'rerouted',
}

export enum DriverStatus {
  PENDING_VERIFICATION = 'pending_verification',
  VERIFIED = 'verified',
  ACTIVE = 'active',
  SUSPENDED = 'suspended',
  BANNED = 'banned',
}

export enum NotificationType {
  ETA_CHANGE = 'eta_change',
  DELAY_ALERT = 'delay_alert',
  REROUTE_SUGGESTION = 'reroute_suggestion',
  SOS_ALERT = 'sos_alert',
  JOURNEY_SHARE = 'journey_share',
  PROMOTIONAL = 'promotional',
  SYSTEM = 'system',
  DEPARTURE_REMINDER = 'departure_reminder',
}

export enum NotificationChannel {
  PUSH = 'push',
  SMS = 'sms',
  EMAIL = 'email',
  IN_APP = 'in_app',
}

export enum AccessibilityMode {
  NONE = 'none',
  ELDERLY = 'elderly',
  WHEELCHAIR = 'wheelchair',
  VISUAL_IMPAIRMENT = 'visual_impairment',
}

export enum EcoRating {
  A_PLUS = 'A+',
  A = 'A',
  B = 'B',
  C = 'C',
  D = 'D',
  F = 'F',
}
