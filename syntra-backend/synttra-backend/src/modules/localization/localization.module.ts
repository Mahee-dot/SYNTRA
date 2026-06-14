import { Injectable } from '@nestjs/common';
import { Controller, Get, Param } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { Public } from '../../common/decorators';

// Supported language codes
export const SUPPORTED_LANGUAGES = [
  'en', 'hi', 'mr', 'ta', 'te', 'kn', 'bn', 'gu', 'ml', 'pa',
] as const;

export type LanguageCode = typeof SUPPORTED_LANGUAGES[number];

// Translation map — keys are canonical English, values are translations
// In production: load from DB or i18n JSON files
const TRANSLATIONS: Record<LanguageCode, Record<string, string>> = {
  en: {
    'route.fastest': 'Fastest Route',
    'route.cheapest': 'Cheapest Route',
    'route.greenest': 'Greenest Route',
    'route.safest': 'Safest Route',
    'route.comfortable': 'Most Comfortable Route',
    'mode.metro': 'Metro',
    'mode.bus': 'Bus',
    'mode.train': 'Local Train',
    'mode.cab': 'Cab',
    'mode.auto': 'Auto-Rickshaw',
    'mode.walking': 'Walking',
    'safety.very_safe': 'Very Safe',
    'safety.safe': 'Safe',
    'safety.moderate': 'Moderate',
    'safety.unsafe': 'Unsafe',
    'instruction.board_at': 'Board at {stop}',
    'instruction.alight_at': 'Alight at {stop}',
    'instruction.walk_to': 'Walk {meters}m to {destination}',
    'instruction.take_mode': 'Take {mode} from {from} to {to}',
    'instruction.platform': 'Platform {number}',
    'fare.estimated': 'Estimated Fare',
    'fare.range': '₹{min} – ₹{max}',
    'carbon.saved': 'You saved {grams}g CO₂ vs a cab',
    'sos.alert': 'SOS Alert — User needs help',
    'eta.minutes': '{n} min',
    'eta.delayed': 'Delayed by {n} min',
  },
  hi: {
    'route.fastest': 'सबसे तेज़ मार्ग',
    'route.cheapest': 'सबसे सस्ता मार्ग',
    'route.greenest': 'हरित मार्ग',
    'route.safest': 'सबसे सुरक्षित मार्ग',
    'route.comfortable': 'सबसे आरामदायक मार्ग',
    'mode.metro': 'मेट्रो',
    'mode.bus': 'बस',
    'mode.train': 'लोकल ट्रेन',
    'mode.cab': 'कैब',
    'mode.auto': 'ऑटो-रिक्शा',
    'mode.walking': 'पैदल',
    'safety.very_safe': 'बहुत सुरक्षित',
    'safety.safe': 'सुरक्षित',
    'safety.moderate': 'मध्यम',
    'safety.unsafe': 'असुरक्षित',
    'instruction.board_at': '{stop} पर सवार हों',
    'instruction.alight_at': '{stop} पर उतरें',
    'instruction.walk_to': '{destination} तक {meters}मी चलें',
    'instruction.take_mode': '{from} से {to} तक {mode} लें',
    'instruction.platform': 'प्लेटफॉर्म {number}',
    'fare.estimated': 'अनुमानित किराया',
    'fare.range': '₹{min} – ₹{max}',
    'carbon.saved': 'आपने कैब की तुलना में {grams}g CO₂ बचाया',
    'sos.alert': 'SOS अलर्ट — उपयोगकर्ता को मदद चाहिए',
    'eta.minutes': '{n} मिनट',
    'eta.delayed': '{n} मिनट की देरी',
  },
  mr: {
    'route.fastest': 'सर्वात जलद मार्ग',
    'route.cheapest': 'सर्वात स्वस्त मार्ग',
    'route.greenest': 'हरित मार्ग',
    'route.safest': 'सर्वात सुरक्षित मार्ग',
    'route.comfortable': 'सर्वात आरामदायक मार्ग',
    'mode.metro': 'मेट्रो',
    'mode.bus': 'बस',
    'mode.train': 'लोकल ट्रेन',
    'mode.cab': 'कॅब',
    'mode.auto': 'ऑटो-रिक्षा',
    'mode.walking': 'चालत',
    'safety.very_safe': 'अतिशय सुरक्षित',
    'safety.safe': 'सुरक्षित',
    'safety.moderate': 'मध्यम',
    'safety.unsafe': 'असुरक्षित',
    'fare.estimated': 'अंदाजे भाडे',
    'fare.range': '₹{min} – ₹{max}',
    'carbon.saved': 'आपण कॅबच्या तुलनेत {grams}g CO₂ वाचवले',
    'eta.minutes': '{n} मिनिटे',
    'eta.delayed': '{n} मिनिटे उशीर',
    'instruction.board_at': '{stop} येथे चढा',
    'instruction.alight_at': '{stop} येथे उतरा',
    'instruction.walk_to': '{destination} पर्यंत {meters}मी चाला',
    'instruction.take_mode': '{from} ते {to} {mode} घ्या',
    'instruction.platform': 'प्लॅटफॉर्म {number}',
    'sos.alert': 'SOS सूचना — वापरकर्त्याला मदत हवी आहे',
  },
  ta: {
    'route.fastest': 'வேகமான பாதை',
    'route.cheapest': 'மலிவான பாதை',
    'route.greenest': 'சுற்றுச்சூழல் பாதை',
    'route.safest': 'பாதுகாப்பான பாதை',
    'route.comfortable': 'வசதியான பாதை',
    'mode.metro': 'மெட்ரோ',
    'mode.bus': 'பேருந்து',
    'mode.train': 'உள்ளூர் ரயில்',
    'mode.cab': 'கேப்',
    'mode.auto': 'ஆட்டோ-ரிக்ஷா',
    'mode.walking': 'நடை',
    'safety.very_safe': 'மிகவும் பாதுகாப்பானது',
    'safety.safe': 'பாதுகாப்பானது',
    'safety.moderate': 'மிதமான',
    'safety.unsafe': 'பாதுகாப்பற்றது',
    'fare.estimated': 'மதிப்பீட்டு கட்டணம்',
    'fare.range': '₹{min} – ₹{max}',
    'carbon.saved': 'நீங்கள் {grams}g CO₂ சேமித்தீர்கள்',
    'eta.minutes': '{n} நிமிடம்',
    'eta.delayed': '{n} நிமிட தாமதம்',
    'instruction.board_at': '{stop} இல் ஏறுங்கள்',
    'instruction.alight_at': '{stop} இல் இறங்குங்கள்',
    'instruction.walk_to': '{destination} க்கு {meters}மீ நடக்கவும்',
    'instruction.take_mode': '{from} இல் இருந்து {to} வரை {mode} எடுக்கவும்',
    'instruction.platform': 'பிளாட்பார்ம் {number}',
    'sos.alert': 'SOS எச்சரிக்கை',
  },
  te: {
    'route.fastest': 'వేగవంతమైన మార్గం',
    'route.cheapest': 'చౌకైన మార్గం',
    'route.greenest': 'పర్యావరణ మార్గం',
    'route.safest': 'సురక్షిత మార్గం',
    'route.comfortable': 'సుఖమైన మార్గం',
    'mode.metro': 'మెట్రో',
    'mode.bus': 'బస్సు',
    'mode.train': 'లోకల్ ట్రైన్',
    'mode.cab': 'క్యాబ్',
    'mode.auto': 'ఆటో-రిక్షా',
    'mode.walking': 'నడక',
    'safety.very_safe': 'చాలా సురక్షితం',
    'safety.safe': 'సురక్షితం',
    'safety.moderate': 'మధ్యస్థం',
    'safety.unsafe': 'అసురక్షితం',
    'fare.estimated': 'అంచనా చార్జీ',
    'fare.range': '₹{min} – ₹{max}',
    'carbon.saved': '{grams}g CO₂ ఆదా చేశారు',
    'eta.minutes': '{n} నిమిషాలు',
    'eta.delayed': '{n} నిమిషాల ఆలస్యం',
    'instruction.board_at': '{stop} వద్ద ఎక్కండి',
    'instruction.alight_at': '{stop} వద్ద దిగండి',
    'instruction.walk_to': '{destination} కి {meters}మీ నడవండి',
    'instruction.take_mode': '{from} నుండి {to} వరకు {mode} తీసుకోండి',
    'instruction.platform': 'ప్లాట్‌ఫారం {number}',
    'sos.alert': 'SOS హెచ్చరిక',
  },
  kn: { 'route.fastest': 'ವೇಗದ ಮಾರ್ಗ', 'route.cheapest': 'ಅಗ್ಗದ ಮಾರ್ಗ', 'mode.metro': 'ಮೆಟ್ರೋ', 'mode.bus': 'ಬಸ್', 'mode.auto': 'ಆಟೋ-ರಿಕ್ಷಾ', 'safety.safe': 'ಸುರಕ್ಷಿತ', 'fare.range': '₹{min} – ₹{max}', 'eta.minutes': '{n} ನಿಮಿಷ', 'instruction.board_at': '{stop} ನಲ್ಲಿ ಹತ್ತಿ', 'instruction.alight_at': '{stop} ನಲ್ಲಿ ಇಳಿ' },
  bn: { 'route.fastest': 'দ্রুততম পথ', 'route.cheapest': 'সস্তা পথ', 'mode.metro': 'মেট্রো', 'mode.bus': 'বাস', 'mode.auto': 'অটো-রিকশা', 'safety.safe': 'নিরাপদ', 'fare.range': '₹{min} – ₹{max}', 'eta.minutes': '{n} মিনিট', 'instruction.board_at': '{stop} এ উঠুন', 'instruction.alight_at': '{stop} এ নামুন' },
  gu: { 'route.fastest': 'સૌથી ઝડપી માર્ગ', 'route.cheapest': 'સૌથી સસ્તો માર્ગ', 'mode.metro': 'મેટ્રો', 'mode.bus': 'બસ', 'mode.auto': 'ઓટો-રિક્ષા', 'safety.safe': 'સુરક્ષિત', 'fare.range': '₹{min} – ₹{max}', 'eta.minutes': '{n} મિનિટ', 'instruction.board_at': '{stop} પર ચઢો', 'instruction.alight_at': '{stop} પર ઉતરો' },
  ml: { 'route.fastest': 'ഏറ്റവും വേഗമേറിയ വഴി', 'route.cheapest': 'ഏറ്റവും ചെലവ് കുറഞ്ഞ വഴി', 'mode.metro': 'മെട്രോ', 'mode.bus': 'ബസ്', 'mode.auto': 'ഓട്ടോ-റിക്ഷ', 'safety.safe': 'സുരക്ഷിതം', 'fare.range': '₹{min} – ₹{max}', 'eta.minutes': '{n} മിനിറ്റ്', 'instruction.board_at': '{stop} ൽ കയറുക', 'instruction.alight_at': '{stop} ൽ ഇറങ്ങുക' },
  pa: { 'route.fastest': 'ਸਭ ਤੋਂ ਤੇਜ਼ ਰਾਹ', 'route.cheapest': 'ਸਭ ਤੋਂ ਸਸਤਾ ਰਾਹ', 'mode.metro': 'ਮੈਟਰੋ', 'mode.bus': 'ਬੱਸ', 'mode.auto': 'ਆਟੋ-ਰਿਕਸ਼ਾ', 'safety.safe': 'ਸੁਰੱਖਿਅਤ', 'fare.range': '₹{min} – ₹{max}', 'eta.minutes': '{n} ਮਿੰਟ', 'instruction.board_at': '{stop} ਤੇ ਚੜ੍ਹੋ', 'instruction.alight_at': '{stop} ਤੇ ਉਤਰੋ' },
};

@Injectable()
export class LocalizationService {
  translate(key: string, lang: string, vars?: Record<string, string | number>): string {
    const langCode = (SUPPORTED_LANGUAGES.includes(lang as LanguageCode) ? lang : 'en') as LanguageCode;
    let text = TRANSLATIONS[langCode]?.[key] ?? TRANSLATIONS.en[key] ?? key;

    if (vars) {
      Object.entries(vars).forEach(([k, v]) => {
        text = text.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
      });
    }
    return text;
  }

  getSupportedLanguages() {
    return SUPPORTED_LANGUAGES.map((code) => ({
      code,
      name: {
        en: { en: 'English', hi: 'Hindi', mr: 'Marathi', ta: 'Tamil', te: 'Telugu', kn: 'Kannada', bn: 'Bengali', gu: 'Gujarati', ml: 'Malayalam', pa: 'Punjabi' }[code],
        native: { en: 'English', hi: 'हिंदी', mr: 'मराठी', ta: 'தமிழ்', te: 'తెలుగు', kn: 'ಕನ್ನಡ', bn: 'বাংলা', gu: 'ગુજરાતી', ml: 'മലയാളം', pa: 'ਪੰਜਾਬੀ' }[code],
      },
    }));
  }

  translateRouteInstructions(segments: any[], lang: string): any[] {
    return segments.map((seg) => ({
      ...seg,
      instruction: this.translate('instruction.take_mode', lang, {
        mode: this.translate(`mode.${seg.mode}`, lang),
        from: seg.fromPoint?.name ?? '',
        to: seg.toPoint?.name ?? '',
      }),
    }));
  }
}

@ApiTags('Localization')
@Controller('localization')
export class LocalizationController {
  constructor(private readonly localizationService: LocalizationService) {}

  @Get('languages')
  @Public()
  @ApiOperation({ summary: 'Get all supported languages with native names' })
  getLanguages() {
    return this.localizationService.getSupportedLanguages();
  }

  @Get('translations/:lang')
  @Public()
  @ApiOperation({ summary: 'Get all translations for a language code' })
  getTranslations(@Param('lang') lang: string) {
    const code = (SUPPORTED_LANGUAGES.includes(lang as LanguageCode) ? lang : 'en') as LanguageCode;
    return { lang: code, translations: TRANSLATIONS[code] };
  }
}

// ── Module ───────────────────────────────────────────────────────────────────
import { Module } from '@nestjs/common';

@Module({
  controllers: [LocalizationController],
  providers: [LocalizationService],
  exports: [LocalizationService],
})
export class LocalizationModule {}
