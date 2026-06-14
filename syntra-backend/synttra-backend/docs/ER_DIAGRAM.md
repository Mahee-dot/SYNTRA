```mermaid
erDiagram
    USERS {
        uuid id PK
        varchar email UK
        varchar phone UK
        boolean phone_verified
        boolean email_verified
        varchar password_hash
        varchar name
        text avatar_url
        enum role
        enum auth_provider
        varchar google_id UK
        boolean is_active
        boolean is_premium
        timestamptz last_login_at
        geometry last_known_location
        varchar fcm_token
        timestamptz created_at
        timestamptz deleted_at
    }

    USER_PREFERENCES {
        uuid id PK
        uuid user_id FK
        varchar language
        enum accessibility_mode
        boolean women_safety_mode
        enum default_route_pref
        int max_walking_meters
        boolean carbon_conscious
        boolean large_font
        boolean high_contrast
        boolean voice_navigation
        boolean push_notifications
        boolean email_notifications
    }

    DRIVERS {
        uuid id PK
        uuid user_id FK
        varchar name
        varchar phone
        text avatar_url
        enum status
        boolean is_verified
        float average_rating
        int total_reviews
        int total_trips
        float safety_score
        float reliability_score
        varchar vehicle_type
        varchar vehicle_number
        varchar license_number
        date license_expiry
        boolean aadhaar_verified
        boolean police_verified
        timestamptz last_active_at
        geometry current_location
    }

    DRIVER_REVIEWS {
        uuid id PK
        uuid driver_id FK
        uuid reviewer_id FK
        uuid journey_id FK
        int rating
        text comment
        boolean is_reported
        varchar report_reason
        varchar status
        timestamptz created_at
    }

    ROUTES {
        uuid id PK
        uuid user_id FK
        enum category
        jsonb origin
        jsonb destination
        int total_duration_seconds
        float total_distance_meters
        numeric fare_estimate_min
        numeric fare_estimate_max
        float co2_grams
        float co2_saved
        float safety_score
        enum safety_level
        float comfort_score
        float accessibility_score
        enum eco_rating
        int transfer_count
        jsonb segments
        boolean is_cached
        timestamptz created_at
    }

    JOURNEYS {
        uuid id PK
        uuid user_id FK
        uuid route_id FK
        enum status
        enum route_category
        jsonb origin
        jsonb destination
        timestamptz scheduled_at
        timestamptz started_at
        timestamptz completed_at
        float progress_fraction
        timestamptz estimated_arrival
        numeric actual_fare
        float actual_co2_grams
        boolean is_shared
        geometry current_location
    }

    TRANSIT_STOPS {
        uuid id PK
        varchar stop_id
        varchar name
        varchar code
        enum mode
        float lat
        float lng
        geometry location
        varchar city
        boolean has_elevator
        boolean has_ramp
        boolean is_wheelchair_accessible
        varchar platform_info
    }

    TRANSIT_ROUTES {
        uuid id PK
        varchar route_id
        varchar short_name
        varchar long_name
        enum mode
        varchar color
        varchar agency_id
    }

    TRANSIT_SCHEDULES {
        uuid id PK
        varchar stop_id FK
        varchar route_id FK
        varchar arrival_time
        varchar departure_time
        int stop_sequence
        varchar headsign
        int delay_seconds
        timestamptz last_updated
    }

    SOS_EVENTS {
        uuid id PK
        uuid user_id FK
        geometry location
        float lat
        float lng
        boolean resolved
        timestamptz resolved_at
        uuid resolved_by
        jsonb contacts_notified
        varchar notes
        timestamptz created_at
    }

    EMERGENCY_CONTACTS {
        uuid id PK
        uuid user_id FK
        varchar name
        varchar phone
        varchar relationship
        boolean is_active
    }

    SAFETY_REPORTS {
        uuid id PK
        uuid reported_by FK
        geometry location
        float lat
        float lng
        varchar incident_type
        text description
        boolean verified
        timestamptz created_at
    }

    SAFETY_ZONES {
        uuid id PK
        geometry location
        geometry boundary
        float safety_score
        enum safety_level
        varchar description
        jsonb metadata
    }

    NOTIFICATIONS {
        uuid id PK
        uuid user_id FK
        enum type
        enum channel
        varchar title
        text body
        jsonb data
        boolean is_read
        timestamptz read_at
        boolean sent
        timestamptz sent_at
        timestamptz created_at
    }

    CARBON_LOGS {
        uuid id PK
        uuid user_id FK
        uuid journey_id FK
        float co2_grams
        float co2_saved
        float distance_km
        enum primary_mode
        enum eco_rating
        timestamptz created_at
    }

    %% Relationships
    USERS ||--o{ USER_PREFERENCES : "has"
    USERS ||--o{ ROUTES : "searches"
    USERS ||--o{ JOURNEYS : "takes"
    USERS ||--o{ DRIVER_REVIEWS : "writes"
    USERS ||--o{ SOS_EVENTS : "triggers"
    USERS ||--o{ EMERGENCY_CONTACTS : "has"
    USERS ||--o{ SAFETY_REPORTS : "submits"
    USERS ||--o{ NOTIFICATIONS : "receives"
    USERS ||--o{ CARBON_LOGS : "accumulates"
    USERS ||--o| DRIVERS : "may_be"
    DRIVERS ||--o{ DRIVER_REVIEWS : "receives"
    JOURNEYS ||--o{ CARBON_LOGS : "generates"
    ROUTES ||--o{ JOURNEYS : "used_in"
    TRANSIT_ROUTES ||--o{ TRANSIT_SCHEDULES : "has"
    TRANSIT_STOPS ||--o{ TRANSIT_SCHEDULES : "has"
```
