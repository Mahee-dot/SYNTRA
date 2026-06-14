import { Controller, Get } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { Public } from '../../common/decorators';
import { Module } from '@nestjs/common';

@ApiTags('About')
@Controller('about')
export class AboutController {
  @Get()
  @Public()
  @ApiOperation({ summary: 'Platform overview and version' })
  getAbout() {
    return {
      name: 'SYNTTRA',
      fullName: 'Unified Smart Mobility Assistant',
      version: '1.0.0',
      tagline: 'One app. Every transport mode. Every city.',
      description:
        'SYNTTRA is an AI-powered multimodal journey planning platform for Indian urban commuters. ' +
        'It aggregates Metro, Local Train, Bus, Cab, Auto-Rickshaw, Walking and Cycling into a single intelligent planner, ' +
        'optimising each journey for time, cost, safety, accessibility and carbon footprint.',
      targetMarket: 'Urban India — Tier 1 & Tier 2 cities',
      supportedModes: ['metro', 'local_train', 'bus', 'cab', 'auto_rickshaw', 'walking', 'cycling', 'bike_taxi'],
      supportedCities: ['Mumbai', 'Delhi', 'Bangalore', 'Hyderabad', 'Pune', 'Chennai', 'Kolkata', 'Ahmedabad'],
      apiVersion: 'v1',
      buildDate: process.env.BUILD_DATE ?? new Date().toISOString(),
    };
  }

  @Get('features')
  @Public()
  @ApiOperation({ summary: 'List all platform features with descriptions' })
  getFeatures() {
    return [
      {
        id: 'route_planning',
        name: 'Smart Route Planning',
        icon: '🧭',
        description: 'AI-powered multimodal route engine returning 5 options: Fastest, Cheapest, Greenest, Safest, and Most Comfortable.',
      },
      {
        id: 'women_safety',
        name: 'Women Safety Mode',
        icon: '♀️',
        description: 'Dedicated mode that avoids isolated streets, recommends top-rated drivers, and surfaces nearby police stations and hospitals.',
      },
      {
        id: 'fare_protection',
        name: 'Auto-Fare Protection',
        icon: '💰',
        description: 'Government-validated auto-rickshaw fare estimates with surge-risk alerts to prevent overcharging.',
      },
      {
        id: 'carbon_tracker',
        name: 'Carbon Footprint Engine',
        icon: '🌿',
        description: 'Calculates CO₂ emissions per route segment, shows total savings vs private car, and awards eco-badges.',
      },
      {
        id: 'offline_support',
        name: 'Offline & Low-Network Mode',
        icon: '📡',
        description: 'Works without internet. Schedules and routes are cached locally; delta sync resumes when connectivity returns.',
      },
      {
        id: 'accessibility',
        name: 'Accessibility Mode',
        icon: '♿',
        description: 'Elderly and wheelchair modes filter for elevator-accessible stations, ramps, and fewer transfers.',
      },
      {
        id: 'multilingual',
        name: 'Multilingual Support',
        icon: '🌐',
        description: 'Full support for English, Hindi, Marathi, Tamil, Telugu, Kannada, Bengali, Gujarati, Malayalam and Punjabi.',
      },
      {
        id: 'sos',
        name: 'One-Tap SOS',
        icon: '🆘',
        description: 'Instantly notifies emergency contacts and shares live location. Surfaces nearest police stations and hospitals.',
      },
    ];
  }

  @Get('safety')
  @Public()
  @ApiOperation({ summary: 'Safety features and how scoring works' })
  getSafetyInfo() {
    return {
      safetyScoring: {
        description: 'Every route receives a Safety Score (0-100) calculated from lighting data, crime statistics, historical incidents, and driver ratings.',
        factors: ['Road lighting index', 'Area crime history', 'Population density', 'User-reported incidents', 'Driver safety score'],
        levels: {
          'Very Safe (80-100)': 'Well-lit, populated, no recent incidents',
          'Safe (60-79)': 'Generally safe with minor concerns',
          'Moderate (40-59)': 'Exercise caution, monitor surroundings',
          'Unsafe (0-39)': 'Avoid if possible, take alternative route',
        },
      },
      womenSafetyMode: {
        description: 'Activates stricter route filtering and driver selection.',
        features: [
          'Avoids isolated and poorly-lit streets',
          'Requires driver rating ≥ 4.5 stars',
          'Verifies driver Aadhaar and police clearance',
          'Shows nearest police stations and hospitals on map',
          'Enables live journey sharing every 30 seconds',
        ],
      },
      sos: {
        description: 'One-tap emergency alert system.',
        hotlines: { police: '100', ambulance: '108', women_helpline: '1091', disaster: '112' },
      },
    };
  }

  @Get('accessibility')
  @Public()
  @ApiOperation({ summary: 'Accessibility features explained' })
  getAccessibilityInfo() {
    return {
      modes: {
        elderly: {
          name: 'Elderly Mode',
          description: 'Minimises walking, avoids stairs, prefers direct routes with fewer transfers and large-font UI.',
        },
        wheelchair: {
          name: 'Wheelchair Mode',
          description: 'Filters for wheelchair-accessible metro gates, ramps, accessible cabs, and barrier-free drop points.',
        },
        visual_impairment: {
          name: 'Visual Impairment Mode',
          description: 'Screen-reader optimised output, audio navigation instructions, high-contrast interface.',
        },
      },
      wcagCompliance: 'WCAG 2.1 Level AA',
    };
  }

  @Get('carbon')
  @Public()
  @ApiOperation({ summary: 'How the carbon footprint engine works' })
  getCarbonInfo() {
    return {
      description: 'Every route shows estimated CO₂ emissions calculated per transport mode based on IPCC emission factors.',
      factors: {
        metro: '22 g CO₂/km',
        local_train: '18 g CO₂/km',
        bus: '68 g CO₂/km',
        cab: '192 g CO₂/km (India avg)',
        auto_rickshaw: '85 g CO₂/km',
        walking: '0 g CO₂/km',
        cycling: '0 g CO₂/km',
      },
      ecoRatings: {
        'A+': 'Under 5g/km — carbon neutral',
        A: '5–25g/km — very low emissions',
        B: '25–50g/km — low emissions',
        C: '50–100g/km — moderate emissions',
        D: '100–150g/km — high emissions',
        F: 'Over 150g/km — very high emissions',
      },
      gamification: 'Monthly carbon savings are tracked. Users earn eco-badges for consistent green choices.',
    };
  }
}

@Module({ controllers: [AboutController] })
export class AboutModule {}
