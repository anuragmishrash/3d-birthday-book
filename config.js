/**
 * ============================================================
 * DIGITAL BIRTHDAY BOOK — CONFIGURATION FILE
 * ============================================================
 * Edit this single file to customize names, dates, messages,
 * photos, and optional surprise features.
 */

export const CONFIG = {
  // Core Personalization
  NAME: 'Shreyashi',
  FROM: 'Your Best Friend',
  DATE: '2026-11-30', // Used for display & optional lock screen (YYYY-MM-DD or DD/MM/YYYY accepted)
  BIRTHDAY_DISPLAY: 'December 02',

  // First page typed-out message
  MESSAGE:
    'Happy Birthday Chudail I wish ..\nI wish you heal from the pain you never talked about\nI wish your silent battles becomes easier \nI wish you could see yourself through my eyes and see how proud I am of you and how muchhh I love you',

  // Lock Screen (she enters her birthday date to unlock)
  ENABLE_LOCK_SCREEN: false,
  LOCK_HINT: 'Enter your birthday (e.g. 30/11 or 2026-11-30)',

  // Extra Surprises (feature flags)
  ENABLE_VOUCHER_PAGE: true,
  VOUCHER_TEXT: 'Valid for 1 free treat, any time.',

  ENABLE_SCRATCH_CARD: true,
  SCRATCH_HIDDEN_MESSAGE: 'You are my favorite person in the whole universe. Always & forever. ♡',

  // Polaroid photo pages (off by default; add your own photos to /public/images/photos/)
  ENABLE_PHOTO_PAGES: false,
  PHOTO_PAGES: [
    {
      image: 'photos/memory-1.jpg',
      caption: 'Our favorite chaotic day ♡'
    },
    {
      image: 'photos/memory-2.jpg',
      caption: 'Still laughing at this!'
    }
  ],

  // Easter egg: tapping this specific item reveals a secret note
  EASTER_EGG: {
    enabled: true,
    targetImage: 'kinder-joy.jpeg',
    secretNote: 'Psst! You found the secret note: I bought extra chocolates just for you. Check your bag! 🍫✨'
  },

  // Finale
  FINALE_TITLE: 'Happy Birthday',
  FINALE_NOTE: 'Thank you for being in my life.',

  // Page Content — EXACT TEXTS
  // Format: { image, topText, bottomText }
  PAGES: [
    {
      image: 'dairy-milk.jpeg',
      topText: 'Your love melt',
      bottomText: 'me like....'
    },
    {
      image: 'kitkat.jpeg',
      topText: 'I never want to take a',
      bottomText: 'break from our relation....'
    },
    {
      image: 'gems.jpeg',
      topText: 'Happiness comes in',
      bottomText: 'little like you....'
    },
    {
      image: '5star.jpeg',
      topText: 'I give you ..... rating',
      bottomText: 'for always being there for me ......'
    },
    {
      image: 'dark-fantasy.jpeg',
      topText: 'My only',
      bottomText: 'is to be with you forever .....'
    },
    {
      image: 'orbit.jpeg',
      topText: 'And my world',
      bottomText: 'around you....'
    },
    {
      image: 'good-day.jpeg',
      topText: 'You are the lifetime supply of',
      bottomText: 'happiness....'
    },
    {
      image: 'kinder-joy.jpeg',
      topText: 'My love for you is unlimited just like',
      bottomText: 'Surprises'
    },
    {
      image: 'fuse.jpeg',
      topText: 'You make my heart goes',
      bottomText: 'Every time I see you'
    },
    {
      image: 'crispello.jpeg',
      topText: 'My mind goes',
      bottomText: 'when I see you ♡'
    },
    {
      image: 'gems.jpeg',
      topText: 'You are the',
      bottomText: 'of my life'
    },
    {
      image: 'dairy-milk.jpeg',
      topText: 'I wish your life to be as sweet as',
      bottomText: ''
    },
    {
      image: 'center-fresh.jpeg',
      topText: 'You give a freshness in my life as',
      bottomText: ''
    },
    {
      image: 'mentos.jpeg',
      topText: 'You add',
      bottomText: 'Freshness to my boring days'
    },
    {
      image: 'perk-plus.jpeg',
      topText: 'Thanks for being the',
      bottomText: 'of my life.'
    }
  ],

  // ============================================================
  // GIFT & VINTAGE TURNTABLE SECTION (appears after book closes)
  // ============================================================
  gift: {
    enabled: true,
    fromName: 'Your Best Friend', // Shown on gift tag, sleeve & closing line
    forName: 'Shreyashi', // Shown on sleeve, vinyl label & closing line
    giftTag: 'A gift from Your Best Friend', // Tag on the gold-wrapped gift box
    sleeveMessage: "For you, because words weren't enough", // Handwritten note on record sleeve
    closingLine: 'Happy Birthday, Shreyashi. - Your Best Friend' // Shown after the song ends
  },

  audio: {
    src: '/images/gift.mp3', // Music file path (also checks /audio/gift.mp3 if missing)
    title: 'Our Song', // Song title printed on the vinyl center label & player caption
    artist: 'For You', // Artist name printed on the vinyl center label & player caption
    volume: 0.35, // Soothing initial music volume (0.0 to 1.0)
    crackleEnabled: true, // Subtle synthesized vinyl crackle bed under the music
    crackleVolume: 0.025 // Keep very low (0.02 - 0.05) for gentle warmth
  },

  turntable: {
    rpm: 33.33, // Standard 33 1/3 RPM (~3.49 rad/s)
    woodTexture: 'walnut', // 'walnut' | 'teak'
    labelColor: '#d94f6b', // Rose-gold center label accent
    showDust: true, // Floating dust motes in the warm lamp beam
    lite: false // Force lite mode (auto-enabled on weak/mobile GPUs anyway)
  },

  // Stage & Book Background Audio
  stageAudio: {
    asciiSrc: '/images/ASCII%20art.mp3',
    maxAsciiSeconds: 15,
    bookTracks: [
      { src: '/images/first.mp3', maxSeconds: 15 },
      { src: '/images/second.mp3', maxSeconds: 35 },
      { src: '/images/third.mp3', maxSeconds: 35 }
    ],
    maxBookTrackSeconds: 35,
    heartSrc: '/images/heart.mp3',
    volume: 0.28 // Soothing background level
  },

  // ============================================================
  // ADAPTIVE QUALITY TIERS (tweakable per device tier)
  // ============================================================
  quality: {
    autoGovernor: true, // Step down tier if 2s avg frame time > 20ms
    tiers: {
      high: {
        maxPixelRatio: 2.0,
        antialias: true,
        bloom: true,
        shadows: true,
        shadowMapSize: 1024,
        particleCount: 280,
        pageSegmentsX: 28,
        pageSegmentsZ: 16,
        maxTextureSize: 1024,
        maxAnisotropy: 8,
        audioReactive: true,
        targetFps: 60
      },
      medium: {
        maxPixelRatio: 1.5,
        antialias: true,
        bloom: false,
        shadows: false, // Uses soft contact shadow quads for 60fps mobile
        shadowMapSize: 512,
        particleCount: 120,
        pageSegmentsX: 20,
        pageSegmentsZ: 12,
        maxTextureSize: 1024,
        maxAnisotropy: 4,
        audioReactive: true,
        targetFps: 60
      },
      low: {
        maxPixelRatio: 1.0,
        antialias: false,
        bloom: false,
        shadows: false,
        shadowMapSize: 256,
        particleCount: 45,
        pageSegmentsX: 14,
        pageSegmentsZ: 8,
        maxTextureSize: 768,
        maxAnisotropy: 2,
        audioReactive: false,
        targetFps: 30
      }
    }
  }
};
