-- =============================================================================
-- OMNIRA DATABASE SCHEMA v1.0
-- PostgreSQL 16 + PostGIS 3.x
-- =============================================================================
-- Run this file on a fresh database:
--   psql -U postgres -c "CREATE DATABASE synttra_db;"
--   psql -U postgres -d synttra_db -c "CREATE EXTENSION postgis;"
--   psql -U postgres -d synttra_db -c "CREATE EXTENSION postgis_topology;"
--   psql -U postgres -d synttra_db -c "CREATE EXTENSION pg_trgm;"
--   psql -U postgres -d synttra_db -c "CREATE EXTENSION uuid-ossp;"
--   psql -U postgres -d synttra_db -f schema.sql
-- =============================================================================

-- ─── Extensions ──────────────────────────────────────────────────────────────
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS postgis_topology;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS uuid-ossp;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- =============================================================================
-- ENUMS
-- =============================================================================

CREATE TYPE user_role AS ENUM ('user', 'driver', 'admin', 'super_admin');
CREATE TYPE auth_provider AS ENUM ('email', 'google', 'phone');
CREATE TYPE transport_mode AS ENUM (
  'metro', 'local_train', 'bus', 'cab', 'auto_rickshaw',
  'walking', 'cycling', 'ferry', 'bike_taxi'
);
CREATE TYPE route_category AS ENUM (
  'fastest', 'cheapest', 'greenest', 'safest', 'most_comfortable'
);
CREATE TYPE safety_level AS ENUM ('very_safe', 'safe', 'moderate', 'unsafe');
CREATE TYPE journey_status AS ENUM (
  'planned', 'active', 'paused', 'completed', 'cancelled', 'rerouted'
);
CREATE TYPE driver_status AS ENUM (
  'pending_verification', 'verified', 'active', 'suspended', 'banned'
);
CREATE TYPE review_status AS ENUM ('active', 'flagged', 'removed');
CREATE TYPE notification_type AS ENUM (
  'eta_change', 'delay_alert', 'reroute_suggestion', 'sos_alert',
  'journey_share', 'promotional', 'system', 'departure_reminder'
);
CREATE TYPE notification_channel AS ENUM ('push', 'sms', 'email', 'in_app');
CREATE TYPE incident_severity AS ENUM ('low', 'medium', 'high', 'critical');
CREATE TYPE gender AS ENUM ('male', 'female', 'non_binary', 'prefer_not_to_say');
CREATE TYPE accessibility_mode AS ENUM (
  'none', 'elderly', 'wheelchair', 'visual_impairment'
);
CREATE TYPE vehicle_type AS ENUM (
  'auto_rickshaw', 'cab_sedan', 'cab_suv', 'cab_mini', 'bike_taxi', 'bus'
);
CREATE TYPE eco_rating AS ENUM ('A+', 'A', 'B', 'C', 'D', 'F');

-- =============================================================================
-- CORE USER TABLES
-- =============================================================================

CREATE TABLE users (
  id                    UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  email                 VARCHAR(255) UNIQUE,
  phone                 VARCHAR(20) UNIQUE,
  phone_verified        BOOLEAN NOT NULL DEFAULT FALSE,
  email_verified        BOOLEAN NOT NULL DEFAULT FALSE,
  password_hash         VARCHAR(255),
  name                  VARCHAR(255) NOT NULL,
  avatar_url            TEXT,
  gender                gender,
  date_of_birth         DATE,
  role                  user_role NOT NULL DEFAULT 'user',
  auth_provider         auth_provider NOT NULL DEFAULT 'email',
  google_id             VARCHAR(255) UNIQUE,
  is_active             BOOLEAN NOT NULL DEFAULT TRUE,
  is_premium            BOOLEAN NOT NULL DEFAULT FALSE,
  premium_expires_at    TIMESTAMPTZ,
  last_login_at         TIMESTAMPTZ,
  last_known_location   GEOMETRY(POINT, 4326),
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at            TIMESTAMPTZ
);

CREATE TABLE user_preferences (
  id                    UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id               UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  language              VARCHAR(10) NOT NULL DEFAULT 'en',
  accessibility_mode    accessibility_mode NOT NULL DEFAULT 'none',
  women_safety_mode     BOOLEAN NOT NULL DEFAULT FALSE,
  default_route_pref    route_category NOT NULL DEFAULT 'fastest',
  avoid_highways        BOOLEAN NOT NULL DEFAULT FALSE,
  avoid_tolls           BOOLEAN NOT NULL DEFAULT FALSE,
  max_walking_meters    INT NOT NULL DEFAULT 1000,
  carbon_conscious      BOOLEAN NOT NULL DEFAULT FALSE,
  large_font            BOOLEAN NOT NULL DEFAULT FALSE,
  high_contrast         BOOLEAN NOT NULL DEFAULT FALSE,
  voice_navigation      BOOLEAN NOT NULL DEFAULT FALSE,
  push_notifications    BOOLEAN NOT NULL DEFAULT TRUE,
  email_notifications   BOOLEAN NOT NULL DEFAULT TRUE,
  sms_notifications     BOOLEAN NOT NULL DEFAULT FALSE,
  preferred_transport   transport_mode[],
  home_location         GEOMETRY(POINT, 4326),
  home_address          TEXT,
  work_location         GEOMETRY(POINT, 4326),
  work_address          TEXT,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id)
);

CREATE TABLE user_safety_contacts (
  id                    UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id               UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name                  VARCHAR(255) NOT NULL,
  phone                 VARCHAR(20) NOT NULL,
  relationship          VARCHAR(100),
  is_primary            BOOLEAN NOT NULL DEFAULT FALSE,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE refresh_tokens (
  id                    UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id               UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash            VARCHAR(255) NOT NULL UNIQUE,
  device_id             VARCHAR(255),
  device_name           VARCHAR(255),
  ip_address            INET,
  user_agent            TEXT,
  expires_at            TIMESTAMPTZ NOT NULL,
  revoked_at            TIMESTAMPTZ,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =============================================================================
-- TRANSPORT NETWORK TABLES
-- =============================================================================

CREATE TABLE cities (
  id                    UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name                  VARCHAR(255) NOT NULL,
  state                 VARCHAR(255) NOT NULL,
  country               VARCHAR(10) NOT NULL DEFAULT 'IN',
  slug                  VARCHAR(100) NOT NULL UNIQUE,
  center_location       GEOMETRY(POINT, 4326) NOT NULL,
  bounding_box          GEOMETRY(POLYGON, 4326),
  timezone              VARCHAR(50) NOT NULL DEFAULT 'Asia/Kolkata',
  is_active             BOOLEAN NOT NULL DEFAULT TRUE,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE transit_agencies (
  id                    UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  city_id               UUID NOT NULL REFERENCES cities(id),
  name                  VARCHAR(255) NOT NULL,
  short_name            VARCHAR(50),
  url                   TEXT,
  phone                 VARCHAR(20),
  modes                 transport_mode[] NOT NULL,
  gtfs_feed_url         TEXT,
  realtime_feed_url     TEXT,
  api_key               TEXT,
  is_active             BOOLEAN NOT NULL DEFAULT TRUE,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE transit_stops (
  id                    UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  agency_id             UUID REFERENCES transit_agencies(id),
  city_id               UUID NOT NULL REFERENCES cities(id),
  gtfs_stop_id          VARCHAR(255),
  name                  VARCHAR(255) NOT NULL,
  name_local            JSONB,            -- {"hi": "...", "mr": "...", ...}
  location              GEOMETRY(POINT, 4326) NOT NULL,
  address               TEXT,
  mode                  transport_mode NOT NULL,
  platform_info         TEXT,
  has_elevator          BOOLEAN NOT NULL DEFAULT FALSE,
  has_ramp              BOOLEAN NOT NULL DEFAULT FALSE,
  has_toilet            BOOLEAN NOT NULL DEFAULT FALSE,
  has_shelter           BOOLEAN NOT NULL DEFAULT FALSE,
  is_accessible         BOOLEAN NOT NULL DEFAULT FALSE,
  is_active             BOOLEAN NOT NULL DEFAULT TRUE,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE transit_routes (
  id                    UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  agency_id             UUID NOT NULL REFERENCES transit_agencies(id),
  city_id               UUID NOT NULL REFERENCES cities(id),
  gtfs_route_id         VARCHAR(255),
  route_number          VARCHAR(50),
  name                  VARCHAR(255) NOT NULL,
  name_local            JSONB,
  mode                  transport_mode NOT NULL,
  color                 VARCHAR(7),
  text_color            VARCHAR(7),
  description           TEXT,
  is_active             BOOLEAN NOT NULL DEFAULT TRUE,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE transit_route_stops (
  id                    UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  route_id              UUID NOT NULL REFERENCES transit_routes(id),
  stop_id               UUID NOT NULL REFERENCES transit_stops(id),
  stop_sequence         INT NOT NULL,
  arrival_offset_sec    INT,             -- seconds from route start
  departure_offset_sec  INT,
  is_timepoint          BOOLEAN NOT NULL DEFAULT FALSE,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (route_id, stop_id, stop_sequence)
);

CREATE TABLE transit_schedules (
  id                    UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  route_id              UUID NOT NULL REFERENCES transit_routes(id),
  service_days          SMALLINT NOT NULL,  -- bitmask: Mon=1,Tue=2,...,Sun=64
  departure_time        TIME NOT NULL,
  frequency_minutes     INT,              -- for frequency-based services
  valid_from            DATE NOT NULL,
  valid_until           DATE,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE live_transit_updates (
  id                    UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  route_id              UUID REFERENCES transit_routes(id),
  stop_id               UUID REFERENCES transit_stops(id),
  trip_id               VARCHAR(255),
  scheduled_arrival     TIMESTAMPTZ,
  predicted_arrival     TIMESTAMPTZ,
  delay_seconds         INT NOT NULL DEFAULT 0,
  vehicle_id            VARCHAR(255),
  vehicle_location      GEOMETRY(POINT, 4326),
  occupancy             VARCHAR(20),     -- EMPTY, MANY_SEATS, FEW_SEATS, FULL
  alert_text            TEXT,
  recorded_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =============================================================================
-- ROUTE PLANNING TABLES
-- =============================================================================

CREATE TABLE route_searches (
  id                    UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id               UUID REFERENCES users(id) ON DELETE SET NULL,
  session_id            VARCHAR(255),
  origin_location       GEOMETRY(POINT, 4326) NOT NULL,
  origin_address        TEXT,
  destination_location  GEOMETRY(POINT, 4326) NOT NULL,
  destination_address   TEXT,
  city_id               UUID REFERENCES cities(id),
  departure_time        TIMESTAMPTZ,
  preferences           JSONB,           -- accessibility, safety mode, etc.
  results_count         INT,
  computation_ms        INT,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE route_options (
  id                    UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  search_id             UUID NOT NULL REFERENCES route_searches(id) ON DELETE CASCADE,
  category              route_category NOT NULL,
  total_duration_min    INT NOT NULL,
  total_distance_m      INT NOT NULL,
  total_cost_inr        NUMERIC(10,2) NOT NULL,
  carbon_grams          NUMERIC(10,2) NOT NULL,
  safety_score          NUMERIC(5,2) NOT NULL CHECK (safety_score BETWEEN 0 AND 100),
  safety_level          safety_level NOT NULL,
  comfort_score         NUMERIC(5,2) NOT NULL CHECK (comfort_score BETWEEN 0 AND 100),
  accessibility_score   NUMERIC(5,2) NOT NULL CHECK (accessibility_score BETWEEN 0 AND 100),
  transfer_count        SMALLINT NOT NULL DEFAULT 0,
  walking_distance_m    INT NOT NULL DEFAULT 0,
  polyline              GEOMETRY(LINESTRING, 4326),
  eta                   TIMESTAMPTZ,
  is_recommended        BOOLEAN NOT NULL DEFAULT FALSE,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE route_segments (
  id                    UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  route_option_id       UUID NOT NULL REFERENCES route_options(id) ON DELETE CASCADE,
  sequence_number       SMALLINT NOT NULL,
  mode                  transport_mode NOT NULL,
  from_stop_id          UUID REFERENCES transit_stops(id),
  to_stop_id            UUID REFERENCES transit_stops(id),
  from_address          TEXT,
  to_address            TEXT,
  from_location         GEOMETRY(POINT, 4326) NOT NULL,
  to_location           GEOMETRY(POINT, 4326) NOT NULL,
  transit_route_id      UUID REFERENCES transit_routes(id),
  route_number          VARCHAR(50),
  boarding_instructions TEXT,
  duration_min          INT NOT NULL,
  distance_m            INT NOT NULL,
  cost_inr              NUMERIC(10,2) NOT NULL DEFAULT 0,
  carbon_grams          NUMERIC(10,2) NOT NULL DEFAULT 0,
  polyline              GEOMETRY(LINESTRING, 4326),
  step_instructions     JSONB,           -- [{distance, instruction, duration}, ...]
  platform_info         TEXT,
  scheduled_departure   TIMESTAMPTZ,
  scheduled_arrival     TIMESTAMPTZ,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE saved_routes (
  id                    UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id               UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  route_option_id       UUID REFERENCES route_options(id),
  name                  VARCHAR(255),
  origin_location       GEOMETRY(POINT, 4326) NOT NULL,
  origin_address        TEXT NOT NULL,
  destination_location  GEOMETRY(POINT, 4326) NOT NULL,
  destination_address   TEXT NOT NULL,
  route_data            JSONB NOT NULL,  -- full route snapshot for offline use
  is_favorite           BOOLEAN NOT NULL DEFAULT FALSE,
  use_count             INT NOT NULL DEFAULT 0,
  last_used_at          TIMESTAMPTZ,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =============================================================================
-- JOURNEY TRACKING TABLES
-- =============================================================================

CREATE TABLE journeys (
  id                    UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id               UUID NOT NULL REFERENCES users(id),
  route_option_id       UUID REFERENCES route_options(id),
  status                journey_status NOT NULL DEFAULT 'planned',
  origin_location       GEOMETRY(POINT, 4326) NOT NULL,
  origin_address        TEXT,
  destination_location  GEOMETRY(POINT, 4326) NOT NULL,
  destination_address   TEXT,
  started_at            TIMESTAMPTZ,
  completed_at          TIMESTAMPTZ,
  cancelled_at          TIMESTAMPTZ,
  estimated_arrival     TIMESTAMPTZ,
  actual_arrival        TIMESTAMPTZ,
  total_cost_inr        NUMERIC(10,2),
  total_carbon_grams    NUMERIC(10,2),
  safety_mode_active    BOOLEAN NOT NULL DEFAULT FALSE,
  share_token           VARCHAR(255) UNIQUE,
  share_expires_at      TIMESTAMPTZ,
  sos_triggered         BOOLEAN NOT NULL DEFAULT FALSE,
  sos_triggered_at      TIMESTAMPTZ,
  reroute_count         SMALLINT NOT NULL DEFAULT 0,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE journey_location_pings (
  id                    UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  journey_id            UUID NOT NULL REFERENCES journeys(id) ON DELETE CASCADE,
  location              GEOMETRY(POINT, 4326) NOT NULL,
  accuracy_meters       NUMERIC(8,2),
  speed_kmh             NUMERIC(8,2),
  heading               NUMERIC(5,2),
  altitude_m            NUMERIC(8,2),
  recorded_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE sos_events (
  id                    UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id               UUID NOT NULL REFERENCES users(id),
  journey_id            UUID REFERENCES journeys(id),
  trigger_type          VARCHAR(50) NOT NULL, -- 'manual', 'auto_anomaly', 'deviation'
  location              GEOMETRY(POINT, 4326),
  address               TEXT,
  contacts_notified     JSONB,           -- list of notified contact phones
  police_notified       BOOLEAN NOT NULL DEFAULT FALSE,
  resolved_at           TIMESTAMPTZ,
  notes                 TEXT,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =============================================================================
-- SAFETY TABLES
-- =============================================================================

CREATE TABLE safety_zones (
  id                    UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  city_id               UUID NOT NULL REFERENCES cities(id),
  name                  VARCHAR(255),
  zone_geometry         GEOMETRY(POLYGON, 4326) NOT NULL,
  safety_score          NUMERIC(5,2) NOT NULL CHECK (safety_score BETWEEN 0 AND 100),
  safety_level          safety_level NOT NULL,
  crime_index           NUMERIC(5,2),
  lighting_score        NUMERIC(5,2),
  crowd_density_score   NUMERIC(5,2),
  is_women_safe         BOOLEAN NOT NULL DEFAULT FALSE,
  data_source           VARCHAR(100),
  valid_from            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  valid_until           TIMESTAMPTZ,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE safety_incidents (
  id                    UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  city_id               UUID REFERENCES cities(id),
  reported_by           UUID REFERENCES users(id),
  location              GEOMETRY(POINT, 4326) NOT NULL,
  incident_type         VARCHAR(100) NOT NULL,
  severity              incident_severity NOT NULL,
  description           TEXT,
  is_verified           BOOLEAN NOT NULL DEFAULT FALSE,
  is_active             BOOLEAN NOT NULL DEFAULT TRUE,
  upvote_count          INT NOT NULL DEFAULT 0,
  expires_at            TIMESTAMPTZ,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE emergency_services (
  id                    UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  city_id               UUID NOT NULL REFERENCES cities(id),
  name                  VARCHAR(255) NOT NULL,
  type                  VARCHAR(50) NOT NULL, -- 'police', 'hospital', 'fire'
  location              GEOMETRY(POINT, 4326) NOT NULL,
  address               TEXT,
  phone                 VARCHAR(20),
  is_24x7               BOOLEAN NOT NULL DEFAULT FALSE,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =============================================================================
-- FARE TABLES
-- =============================================================================

CREATE TABLE fare_rules (
  id                    UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  city_id               UUID NOT NULL REFERENCES cities(id),
  mode                  transport_mode NOT NULL,
  vehicle_type          vehicle_type,
  base_fare_inr         NUMERIC(8,2) NOT NULL,
  per_km_rate_inr       NUMERIC(8,4) NOT NULL,
  waiting_charge_per_min NUMERIC(8,4) NOT NULL DEFAULT 0,
  night_surcharge_pct   NUMERIC(5,2) NOT NULL DEFAULT 0,
  night_start_hour      SMALLINT NOT NULL DEFAULT 22,
  night_end_hour        SMALLINT NOT NULL DEFAULT 6,
  minimum_fare_inr      NUMERIC(8,2) NOT NULL DEFAULT 0,
  maximum_fare_inr      NUMERIC(8,2),
  tax_pct               NUMERIC(5,2) NOT NULL DEFAULT 0,
  effective_from        DATE NOT NULL,
  effective_until       DATE,
  government_approved   BOOLEAN NOT NULL DEFAULT TRUE,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =============================================================================
-- DRIVER TABLES
-- =============================================================================

CREATE TABLE drivers (
  id                    UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id               UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name                  VARCHAR(255) NOT NULL,
  phone                 VARCHAR(20) NOT NULL,
  profile_image_url     TEXT,
  license_number        VARCHAR(100),
  license_verified      BOOLEAN NOT NULL DEFAULT FALSE,
  aadhaar_verified      BOOLEAN NOT NULL DEFAULT FALSE,
  police_verified       BOOLEAN NOT NULL DEFAULT FALSE,
  status                driver_status NOT NULL DEFAULT 'pending_verification',
  mode                  transport_mode NOT NULL,
  vehicle_type          vehicle_type NOT NULL,
  vehicle_number        VARCHAR(50),
  vehicle_model         VARCHAR(100),
  vehicle_year          SMALLINT,
  vehicle_color         VARCHAR(50),
  city_id               UUID REFERENCES cities(id),
  avg_rating            NUMERIC(3,2) NOT NULL DEFAULT 0,
  total_reviews         INT NOT NULL DEFAULT 0,
  safety_score          NUMERIC(5,2) NOT NULL DEFAULT 0,
  total_trips           INT NOT NULL DEFAULT 0,
  acceptance_rate       NUMERIC(5,2) NOT NULL DEFAULT 0,
  cancellation_rate     NUMERIC(5,2) NOT NULL DEFAULT 0,
  is_active             BOOLEAN NOT NULL DEFAULT FALSE,
  current_location      GEOMETRY(POINT, 4326),
  last_location_at      TIMESTAMPTZ,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id)
);

-- =============================================================================
-- REVIEW TABLES
-- =============================================================================

CREATE TABLE reviews (
  id                    UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  driver_id             UUID NOT NULL REFERENCES drivers(id) ON DELETE CASCADE,
  reviewer_id           UUID NOT NULL REFERENCES users(id) ON DELETE SET NULL,
  journey_id            UUID REFERENCES journeys(id),
  rating                SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  review_text           TEXT,
  tags                  TEXT[],          -- ['punctual', 'safe', 'clean', ...]
  status                review_status NOT NULL DEFAULT 'active',
  is_anonymous          BOOLEAN NOT NULL DEFAULT FALSE,
  helpful_count         INT NOT NULL DEFAULT 0,
  reported_count        INT NOT NULL DEFAULT 0,
  admin_note            TEXT,
  moderated_at          TIMESTAMPTZ,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE review_reports (
  id                    UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  review_id             UUID NOT NULL REFERENCES reviews(id) ON DELETE CASCADE,
  reporter_id           UUID NOT NULL REFERENCES users(id),
  reason                VARCHAR(100) NOT NULL,
  description           TEXT,
  resolved              BOOLEAN NOT NULL DEFAULT FALSE,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =============================================================================
-- CARBON TRACKING TABLES
-- =============================================================================

CREATE TABLE carbon_emission_factors (
  id                    UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  mode                  transport_mode NOT NULL,
  co2_grams_per_km      NUMERIC(10,4) NOT NULL,
  source                VARCHAR(100),   -- 'IPCC', 'MoEFCC', 'estimated'
  load_factor           NUMERIC(5,2) NOT NULL DEFAULT 1.0,
  effective_from        DATE NOT NULL,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (mode, effective_from)
);

CREATE TABLE user_carbon_summary (
  id                    UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id               UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  month                 DATE NOT NULL,          -- first day of month
  total_carbon_grams    NUMERIC(12,4) NOT NULL DEFAULT 0,
  carbon_saved_grams    NUMERIC(12,4) NOT NULL DEFAULT 0,
  green_miles           INT NOT NULL DEFAULT 0,
  journey_count         INT NOT NULL DEFAULT 0,
  eco_rating            eco_rating,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, month)
);

-- =============================================================================
-- NOTIFICATION TABLES
-- =============================================================================

CREATE TABLE notifications (
  id                    UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id               UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type                  notification_type NOT NULL,
  channel               notification_channel NOT NULL,
  title                 VARCHAR(255) NOT NULL,
  body                  TEXT NOT NULL,
  data                  JSONB,
  is_read               BOOLEAN NOT NULL DEFAULT FALSE,
  read_at               TIMESTAMPTZ,
  sent_at               TIMESTAMPTZ,
  failed_at             TIMESTAMPTZ,
  failure_reason        TEXT,
  journey_id            UUID REFERENCES journeys(id),
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE device_tokens (
  id                    UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id               UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token                 TEXT NOT NULL UNIQUE,
  platform              VARCHAR(20) NOT NULL, -- 'ios', 'android', 'web'
  device_id             VARCHAR(255),
  is_active             BOOLEAN NOT NULL DEFAULT TRUE,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =============================================================================
-- ANALYTICS TABLES
-- =============================================================================

CREATE TABLE analytics_events (
  id                    UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id               UUID REFERENCES users(id),
  session_id            VARCHAR(255),
  event_name            VARCHAR(100) NOT NULL,
  event_data            JSONB,
  city_id               UUID REFERENCES cities(id),
  location              GEOMETRY(POINT, 4326),
  platform              VARCHAR(20),
  app_version           VARCHAR(20),
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =============================================================================
-- INDEXES
-- =============================================================================

-- Users
CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_phone ON users(phone);
CREATE INDEX idx_users_role ON users(role);
CREATE INDEX idx_users_is_active ON users(is_active);

-- Spatial indexes
CREATE INDEX idx_user_preferences_home ON user_preferences USING GIST (home_location);
CREATE INDEX idx_user_preferences_work ON user_preferences USING GIST (work_location);
CREATE INDEX idx_transit_stops_location ON transit_stops USING GIST (location);
CREATE INDEX idx_transit_stops_city ON transit_stops(city_id);
CREATE INDEX idx_transit_stops_mode ON transit_stops(mode);
CREATE INDEX idx_safety_zones_geom ON safety_zones USING GIST (zone_geometry);
CREATE INDEX idx_safety_zones_city ON safety_zones(city_id);
CREATE INDEX idx_safety_incidents_location ON safety_incidents USING GIST (location);
CREATE INDEX idx_emergency_services_location ON emergency_services USING GIST (location);
CREATE INDEX idx_journey_pings_location ON journey_location_pings USING GIST (location);
CREATE INDEX idx_route_searches_origin ON route_searches USING GIST (origin_location);
CREATE INDEX idx_route_searches_dest ON route_searches USING GIST (destination_location);
CREATE INDEX idx_drivers_location ON drivers USING GIST (current_location);

-- Journey
CREATE INDEX idx_journeys_user ON journeys(user_id);
CREATE INDEX idx_journeys_status ON journeys(status);
CREATE INDEX idx_journeys_share_token ON journeys(share_token) WHERE share_token IS NOT NULL;
CREATE INDEX idx_journey_pings_journey ON journey_location_pings(journey_id);
CREATE INDEX idx_journey_pings_recorded ON journey_location_pings(recorded_at);

-- Routes
CREATE INDEX idx_route_searches_user ON route_searches(user_id);
CREATE INDEX idx_route_searches_created ON route_searches(created_at);
CREATE INDEX idx_route_options_search ON route_options(search_id);
CREATE INDEX idx_route_options_category ON route_options(category);
CREATE INDEX idx_route_segments_option ON route_segments(route_option_id);
CREATE INDEX idx_saved_routes_user ON saved_routes(user_id);
CREATE INDEX idx_saved_routes_favorite ON saved_routes(user_id, is_favorite);

-- Transit
CREATE INDEX idx_live_updates_route ON live_transit_updates(route_id);
CREATE INDEX idx_live_updates_stop ON live_transit_updates(stop_id);
CREATE INDEX idx_live_updates_recorded ON live_transit_updates(recorded_at);
CREATE INDEX idx_transit_route_stops_route ON transit_route_stops(route_id);
CREATE INDEX idx_transit_route_stops_stop ON transit_route_stops(stop_id);

-- Drivers & Reviews
CREATE INDEX idx_drivers_user ON drivers(user_id);
CREATE INDEX idx_drivers_city ON drivers(city_id);
CREATE INDEX idx_drivers_status ON drivers(status);
CREATE INDEX idx_drivers_mode ON drivers(mode);
CREATE INDEX idx_reviews_driver ON reviews(driver_id);
CREATE INDEX idx_reviews_reviewer ON reviews(reviewer_id);
CREATE INDEX idx_reviews_status ON reviews(status);
CREATE INDEX idx_reviews_rating ON reviews(rating);

-- Notifications
CREATE INDEX idx_notifications_user ON notifications(user_id);
CREATE INDEX idx_notifications_type ON notifications(type);
CREATE INDEX idx_notifications_unread ON notifications(user_id, is_read) WHERE is_read = FALSE;
CREATE INDEX idx_device_tokens_user ON device_tokens(user_id);

-- Refresh tokens
CREATE INDEX idx_refresh_tokens_user ON refresh_tokens(user_id);
CREATE INDEX idx_refresh_tokens_hash ON refresh_tokens(token_hash);

-- Analytics
CREATE INDEX idx_analytics_user ON analytics_events(user_id);
CREATE INDEX idx_analytics_event ON analytics_events(event_name);
CREATE INDEX idx_analytics_created ON analytics_events(created_at);

-- Text search
CREATE INDEX idx_transit_stops_name_trgm ON transit_stops USING GIN (name gin_trgm_ops);
CREATE INDEX idx_cities_name_trgm ON cities USING GIN (name gin_trgm_ops);

-- =============================================================================
-- UPDATED_AT TRIGGER
-- =============================================================================

CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_users_updated_at BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_user_preferences_updated_at BEFORE UPDATE ON user_preferences
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_transit_stops_updated_at BEFORE UPDATE ON transit_stops
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_drivers_updated_at BEFORE UPDATE ON drivers
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_reviews_updated_at BEFORE UPDATE ON reviews
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_journeys_updated_at BEFORE UPDATE ON journeys
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_safety_zones_updated_at BEFORE UPDATE ON safety_zones
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_device_tokens_updated_at BEFORE UPDATE ON device_tokens
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- =============================================================================
-- SEED DATA — Cities
-- =============================================================================

INSERT INTO cities (name, state, slug, center_location, timezone) VALUES
  ('Mumbai', 'Maharashtra', 'mumbai',
   ST_SetSRID(ST_MakePoint(72.8777, 19.0760), 4326), 'Asia/Kolkata'),
  ('Delhi', 'Delhi', 'delhi',
   ST_SetSRID(ST_MakePoint(77.1025, 28.7041), 4326), 'Asia/Kolkata'),
  ('Bengaluru', 'Karnataka', 'bengaluru',
   ST_SetSRID(ST_MakePoint(77.5946, 12.9716), 4326), 'Asia/Kolkata'),
  ('Pune', 'Maharashtra', 'pune',
   ST_SetSRID(ST_MakePoint(73.8567, 18.5204), 4326), 'Asia/Kolkata'),
  ('Hyderabad', 'Telangana', 'hyderabad',
   ST_SetSRID(ST_MakePoint(78.4867, 17.3850), 4326), 'Asia/Kolkata');

-- =============================================================================
-- SEED DATA — Carbon Emission Factors (Source: IPCC + MoEFCC India)
-- =============================================================================

INSERT INTO carbon_emission_factors (mode, co2_grams_per_km, source, load_factor, effective_from) VALUES
  ('metro',         41.0,  'IPCC+India Grid',  0.5,  '2024-01-01'),
  ('local_train',   35.0,  'IPCC+India Grid',  0.6,  '2024-01-01'),
  ('bus',           89.0,  'IPCC',             0.4,  '2024-01-01'),
  ('cab',          171.0,  'IPCC',             1.0,  '2024-01-01'),
  ('auto_rickshaw', 93.0,  'MoEFCC India',     1.0,  '2024-01-01'),
  ('walking',        0.0,  'zero-emission',    1.0,  '2024-01-01'),
  ('cycling',        5.0,  'lifecycle',        1.0,  '2024-01-01'),
  ('ferry',        120.0,  'IPCC',             0.5,  '2024-01-01'),
  ('bike_taxi',     75.0,  'estimated',        1.0,  '2024-01-01');

-- =============================================================================
-- SEED DATA — Fare Rules (Mumbai)
-- =============================================================================

INSERT INTO fare_rules (city_id, mode, vehicle_type, base_fare_inr, per_km_rate_inr,
  waiting_charge_per_min, night_surcharge_pct, minimum_fare_inr, effective_from, government_approved)
SELECT id, 'auto_rickshaw', 'auto_rickshaw', 21.00, 14.04, 1.77, 25.0, 21.00, '2024-01-01', TRUE
FROM cities WHERE slug = 'mumbai';

INSERT INTO fare_rules (city_id, mode, vehicle_type, base_fare_inr, per_km_rate_inr,
  waiting_charge_per_min, night_surcharge_pct, minimum_fare_inr, effective_from, government_approved)
SELECT id, 'auto_rickshaw', 'auto_rickshaw', 20.00, 12.41, 1.50, 25.0, 20.00, '2024-01-01', TRUE
FROM cities WHERE slug = 'pune';
