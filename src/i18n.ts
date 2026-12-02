// English / Tibetan UI strings. Tibetan wording is a first draft and should be
// reviewed by a native reader before launch.

export type Lang = 'en' | 'bo';

const STRINGS = {
  title: { en: 'WeBuddhist Space', bo: 'WeBuddhist Space' },
  brand: { en: 'WeBuddhist Space', bo: 'WeBuddhist Space' },
  instruments: { en: 'Instruments', bo: 'རོལ་ཆ།' },
  tapHint: { en: 'Tap the instrument, or press Space', bo: 'མནན་ནས་རྡུང་། Space ཡིས་ཀྱང་རྡུང་ཆོག' },
  bowlHint: { en: 'Tap to strike, or circle the rim to make it sing', bo: 'མནན་ནས་རྡུང་། ཁ་ཟུར་ལ་བསྐོར་ན་སྒྲ་སྒྲོག' },
  bowStyle: { en: 'Way of bowing', bo: 'ཕྱག་འཚལ་སྟངས།' },
  'tibetan-prostration': { en: 'Full prostration', bo: 'རྐྱང་ཕྱག' },
  'five-point': { en: 'Five-point bow', bo: 'ཡན་ལག་ལྔའི་ཕྱག' },
  'east-asian-bow': { en: 'Kneeling bow', bo: 'པུས་མོ་བཙུགས་ཕྱག' },
  'standing-bow': { en: 'Standing bow', bo: 'ལངས་ཕྱག' },
  music: { en: 'Music', bo: 'རོལ་དབྱངས།' },
  musicSub: { en: 'Background music for this temple', bo: 'ལྷ་ཁང་འདིའི་རྒྱབ་ལྗོངས་རོལ་དབྱངས།' },
  none: { en: 'None', bo: 'མེད།' },
  chantPick: { en: 'Chant', bo: 'ཁ་འདོན།' },
  synthChant: { en: 'Om (synthesized)', bo: 'ༀ། (བཟོ་བཅོས།)' },
  studio: { en: 'Audio studio', bo: 'སྒྲ་སྒྲིག་ཁང་།' },
  openingHall: { en: 'Opening the hall', bo: 'ལྷ་ཁང་གི་སྒོ་འབྱེད་བཞིན་པ།' },
  restingTitle: { en: 'Resting for a moment', bo: 'ཅུང་ཙམ་ངལ་གསོ་བཞིན་པ།' },
  continueHere: { en: 'Continue resting here', bo: 'འདིར་མུ་མཐུད་ནས་ངལ་གསོ།' },
  enter: { en: 'Enter', bo: 'ནང་དུ་ཕེབས།' },

  hintDesktop: { en: 'Click the ground to walk. Drag to look around, scroll to zoom.', bo: 'ས་ངོས་ལ་མནན་ནས་འགྲོ། འཐེན་ནས་ཁོར་ཡུག་ལྟ། འཁོར་ལོས་ཆེ་ཆུང་།' },
  hintTouch: { en: 'Tap the ground to walk, hold to run. Swipe to look around, pinch to zoom.', bo: 'མནན་ནས་འགྲོ། ཡུན་རིང་མནན་ན་རྒྱུག ཤུད་ནས་ལྟ། སོར་མོ་གཉིས་ཀྱིས་ཆེ་ཆུང་།' },
  hintBowing: { en: 'Keep looking around while you wait, or stop', bo: 'སྒུག་རིང་ཁོར་ཡུག་ལ་ལྟ་ཆོག  ཡང་ན་མཚམས་འཇོག' },

  palms: { en: 'Palms', bo: 'ཐལ་མོ།' },
  palmsLong: { en: 'Palms-together greeting', bo: 'ཐལ་མོ་སྦྱར་ནས་འཚམས་འདྲི།' },
  bow: { en: 'Prostrate', bo: 'ཕྱག་འཚལ།' },
  stopBow: { en: 'Stop', bo: 'མཚམས་འཇོག' },
  moktak: { en: 'Wood fish', bo: 'ཤིང་ཉ།' },
  beads: { en: 'Mala', bo: 'ཕྲེང་བ།' },
  incense: { en: 'Offer incense', bo: 'སྤོས་འབུལ།' },
  soundCredits: { en: 'Instrument recordings: sources and licenses', bo: 'རོལ་ཆའི་སྒྲ་ཕབ་ཀྱི་འབྱུང་ཁུངས་དང་ཆོག་མཆན།' },
  done: { en: 'Done', bo: 'ཚར།' },
  practice: { en: 'Practice', bo: 'ཉམས་ལེན།' },
  offer: { en: 'Offer', bo: 'མཆོད་པ།' },
  kora: { en: 'Circumambulate', bo: 'སྐོར་བ།' },
  stopKora: { en: 'Stop walking', bo: 'སྐོར་བ་མཚམས་འཇོག' },
  koraStart: { en: 'Walking clockwise round the temple, keeping it on your right', bo: 'ལྷ་ཁང་གཡས་སུ་བཞག་སྟེ་སྐོར་བ་བྱེད་བཞིན།' },
  koraRound: { en: 'Round {n} complete', bo: 'སྐོར་བ་ {n} གྲུབ།' },
  offerTitle: { en: 'Make an offering', bo: 'མཆོད་པ་འབུལ།' },
  offerSub: { en: 'Flowers fall over the nearest shrine, and everyone in the room sees them.', bo: 'མེ་ཏོག་ཉེ་ཤོས་ཀྱི་མཆོད་གནས་སུ་འབབ། ཁང་མིག་འདིའི་མི་ཚང་མས་མཐོང་།' },
  flowers: { en: 'Flowers', bo: 'མེ་ཏོག' },
  incenseTitle: { en: 'Incense', bo: 'སྤོས།' },
  incenseSub: { en: 'Three sticks in the brass holder at the nearest shrine', bo: 'མཆོད་གནས་ཉེ་ཤོས་ཀྱི་སྤོས་ཕོར་དུ་སྤོས་རིལ་གསུམ།' },
  flowersFall: { en: 'Your flowers are falling like rain', bo: 'ཁྱེད་ཀྱི་མེ་ཏོག་ཆར་ལྟར་འབབ་བཞིན།' },
  offerWalk: { en: 'Walking to the shrine', bo: 'མཆོད་གནས་སུ་འགྲོ་བཞིན།' },
  eyesView: { en: 'See through your own eyes (zoom all the way in)', bo: 'རང་གི་མིག་ནས་ལྟ།' },

  listenChant: { en: 'Listen to chanting', bo: 'ཁ་འདོན་ཉན།' },
  stopChant: { en: 'Stop chanting', bo: 'ཁ་འདོན་མཚམས་འཇོག' },
  listeningTogether: { en: 'Listening together', bo: 'མཉམ་དུ་ཉན་བཞིན།' },
  dawnService: { en: 'Dawn prayers', bo: 'ཞོགས་པའི་ཆོས་སྤྱོད།' },
  eveningService: { en: 'Evening prayers', bo: 'དགོང་མོའི་ཆོས་སྤྱོད།' },

  soundOn: { en: 'Turn sound on', bo: 'སྒྲ་ཕྱེ།' },
  soundOff: { en: 'Turn sound off', bo: 'སྒྲ་བཀག' },
  settings: { en: 'Settings', bo: 'སྒྲིག་འགོད།' },
  mySounds: { en: 'What I hear', bo: 'ངས་ཐོས་པའི་སྒྲ།' },
  mySoundsSub: { en: 'Three sounds, to your own taste', bo: 'སྒྲ་རིགས་གསུམ་རང་འདོད་ལྟར།' },
  ambient: { en: 'Ambience', bo: 'ཁོར་ཡུག་གི་སྒྲ།' },
  ambientSub: { en: 'Wind and birdsong', bo: 'རླུང་དང་བྱ་སྐད།' },
  effects: { en: 'Effects', bo: 'བྱ་སྤྱོད་ཀྱི་སྒྲ།' },
  effectsSub: { en: 'My bowl, mala and wood fish', bo: 'ངའི་ཏིང་ཤགས། ཕྲེང་བ། ཤིང་ཉ།' },
  chanting: { en: 'Chanting', bo: 'ཁ་འདོན།' },
  chantingSub: { en: 'Personal listening only you hear', bo: 'རང་ཉིད་ཁོ་ནས་ཐོས་པའི་ཁ་འདོན།' },
  background: { en: 'Background playback', bo: 'རྒྱབ་ལྗོངས་སུ་གཏོང་།' },
  backgroundOn: { en: 'Your sounds continue in other tabs.', bo: 'ཤོག་ངོས་གཞན་དུའང་སྒྲ་མུ་མཐུད།' },
  backgroundOff: { en: 'All sounds pause when you switch tabs.', bo: 'ཤོག་ངོས་བརྗེས་ན་སྒྲ་ཚང་མ་མཚམས་འཇོག' },
  on: { en: 'On', bo: 'ཕྱེ།' },
  off: { en: 'Off', bo: 'བཀག' },
  language: { en: 'Language', bo: 'སྐད་ཡིག' },
  controls: { en: 'Controls', bo: 'འགུལ་སྟངས།' },
  // pairs of cells for the .keys grid: what to do, then how
  controlsBody: {
    en: '<span>Walk</span><span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> or the arrow keys, or click the ground</span>'
      + '<span>Run</span><span>Hold <kbd>Shift</kbd> while you walk</span>'
      + '<span>Crouch</span><span>Hold <kbd>C</kbd></span>'
      + '<span>Jump</span><span><kbd>Space</kbd></span>'
      + '<span>Look around</span><span>Drag, and scroll to zoom</span>'
      + '<span>Through your eyes</span><span>Zoom all the way in, or the eye button; the mouse looks around, <kbd>Esc</kbd> to leave</span>'
      + '<span>Map</span><span><kbd>M</kbd>, or the map button: where to do what</span>'
      + '<span>Prostrate</span><span>Hold <kbd>T</kbd>, and hold it again to stop (or press <kbd>1</kbd>)</span>'
      + '<span>Mala</span><span><kbd>2</kbd></span>'
      + '<span>Palms together</span><span><kbd>3</kbd></span>'
      + '<span>Instruments</span><span><kbd>5</kbd></span>'
      + '<span>Close</span><span><kbd>Esc</kbd></span>',
    bo: '<span>འགྲོ།</span><span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> དང་མདའ་རྟགས། ཡང་ན་ས་ངོས་མནན།</span>'
      + '<span>རྒྱུག</span><span><kbd>Shift</kbd> མནན་ནས་འཛིན།</span>'
      + '<span>ལུས་སྒུར།</span><span><kbd>C</kbd> མནན་ནས་འཛིན།</span>'
      + '<span>མཆོང་།</span><span><kbd>Space</kbd></span>'
      + '<span>ཁོར་ཡུག་ལྟ།</span><span>འཐེན། འཁོར་ལོས་ཆེ་ཆུང་།</span>'
      + '<span>རང་མིག་གིས་ལྟ།</span><span>ཉེ་རུ་བཏང་། ཡང་ན་མིག་གི་མཐེབ། ཙི་ཙིས་ལྟ། <kbd>Esc</kbd> ཡིས་ཕྱིར་ཐོན།</span>'
      + '<span>ས་ཁྲ།</span><span><kbd>M</kbd> ཡང་ན་ས་ཁྲའི་མཐེབ།</span>'
      + '<span>ཕྱག་འཚལ།</span><span><kbd>T</kbd> མནན་ནས་འཛིན། ཡང་བསྐྱར་འཛིན་ན་མཚམས་འཇོག (<kbd>1</kbd> ཡང་ཆོག)</span>'
      + '<span>ཕྲེང་བ།</span><span><kbd>2</kbd></span>'
      + '<span>ཐལ་མོ།</span><span><kbd>3</kbd></span>'
      + '<span>རོལ་ཆ།</span><span><kbd>5</kbd></span>'
      + '<span>ཁ་རྒྱག</span><span><kbd>Esc</kbd></span>',
  },

  eyesMouse: { en: 'Move the mouse to look around. Esc to leave.', bo: 'ཙི་ཙིས་ཁོར་ཡུག་ལྟ། Esc ཡིས་ཕྱིར་ཐོན།' },
  eyesClick: { en: 'Click the view to look around with the mouse', bo: 'མཐོང་སྣང་ལ་མནན་ནས་ཙི་ཙིས་ལྟ།' },

  map: { en: 'Map', bo: 'ས་ཁྲ།' },
  mapOpen: { en: 'Map (M)', bo: 'ས་ཁྲ། (M)' },
  mapSub: { en: 'Where to do what. Tap a place to go there.', bo: 'གང་དུ་ཅི་བྱེད། གནས་ཤིག་མནན་ན་དེར་འགྲོ།' },
  mapYou: { en: 'You', bo: 'ཁྱེད་རང་།' },
  mapOthers: { en: 'Other visitors', bo: 'མཉམ་དུ་ཡོད་མཁན།' },
  mapSeat: { en: 'Seats', bo: 'གདན།' },
  mapSeatSub: { en: 'Sit to meditate; from a seat you can also prostrate or count the mala', bo: 'གདན་ཐོག་བསྡད་ནས་སྒོམ། ཕྱག་འཚལ་དང་ཕྲེང་བ་བགྲང་ཡང་ཆོག' },
  mapOffer: { en: 'Offering places', bo: 'མཆོད་གནས།' },
  mapOfferSub: { en: 'Offer flowers or incense before the image', bo: 'སྐུ་མདུན་དུ་མེ་ཏོག་དང་སྤོས་འབུལ།' },
  mapBurner: { en: 'Incense burner', bo: 'སྤོས་ཕོར།' },
  mapBurnerSub: { en: 'Light incense; everyone sees the smoke', bo: 'སྤོས་སྦར། དུ་བ་ཚང་མས་མཐོང་།' },
  mapKora: { en: 'Circumambulation path', bo: 'སྐོར་ལམ།' },
  mapKoraSub: { en: 'Walk it clockwise, the shrine on your right', bo: 'མཆོད་གནས་གཡས་སུ་བཞག་སྟེ་སྐོར།' },
  mapBoard: { en: 'Notice board', bo: 'གསལ་བསྒྲགས་པང་ལེབ།' },
  mapBoardSub: { en: 'What is on: read about events, watch them live', bo: 'མཛད་སྒོའི་གནས་ཚུལ་ཀློག ཐད་གཏོང་ལྟ།' },

  // the notice board and its sheet (src/noticeboard.ts, src/events-ui.ts)
  evTitle: { en: 'What is on', bo: 'མཛད་སྒོ།' },
  evHere: { en: 'At this temple', bo: 'གནས་འདིར།' },
  evElsewhere: { en: 'Elsewhere and online', bo: 'གནས་གཞན་དང་དྲ་ཐོག' },
  evNone: { en: 'Nothing is on just now. Come back soon.', bo: 'ད་ལྟ་མཛད་སྒོ་མེད། ཡང་བསྐྱར་ཕེབས།' },
  evNoneHere: { en: 'Nothing is held at this temple just now; this is what is on elsewhere.', bo: 'ད་ལྟ་གནས་འདིར་མཛད་སྒོ་མེད། གནས་གཞན་གྱི་མཛད་སྒོ་འདི་རེད།' },
  evLoading: { en: 'Reading the board…', bo: 'ཀློག་བཞིན་པ།' },
  evFailed: { en: 'The events could not be fetched. Try again in a moment.', bo: 'མཛད་སྒོ་ལེན་མ་ཐུབ། ཅུང་ཙམ་ནས་ཡང་བསྐྱར་ཚོད་ལྟ་གནང་།' },
  evRetry: { en: 'Try again', bo: 'ཡང་བསྐྱར།' },
  evLive: { en: 'Live now', bo: 'ད་ལྟ་ཐད་གཏོང་།' },
  evToday: { en: 'Today {time}', bo: 'དེ་རིང་ {time}' },
  evTomorrow: { en: 'Tomorrow {time}', bo: 'སང་ཉིན་ {time}' },
  evInMinutes: { en: 'In {n} min', bo: 'སྐར་མ་ {n} རྗེས།' },
  evUntil: { en: 'until {time}', bo: '{time} བར།' },
  evDaily: { en: 'Each day {from}–{to}', bo: 'ཉིན་རེར་ {from}–{to}' },
  evWeekly: { en: 'Every week', bo: 'བདུན་ཕྲག་རེར།' },
  evMonthly: { en: 'Every month', bo: 'ཟླ་རེར།' },
  evYearly: { en: 'Every year', bo: 'ལོ་རེར།' },
  evDailyRepeat: { en: 'Every day', bo: 'ཉིན་རེར།' },
  evOnline: { en: 'Online', bo: 'དྲ་ཐོག' },
  evInPerson: { en: 'In person', bo: 'དངོས་སུ།' },
  evHybrid: { en: 'In person and online', bo: 'དངོས་སུ་དང་དྲ་ཐོག' },
  evYourTime: { en: 'Your time: {time}', bo: 'ཁྱེད་ཀྱི་དུས་ཚོད། {time}' },
  evWhen: { en: 'When', bo: 'དུས།' },
  evWhere: { en: 'Where', bo: 'གནས།' },
  evWatch: { en: 'Watch', bo: 'ལྟ།' },
  evWatchLive: { en: 'Watch live', bo: 'ཐད་གཏོང་ལྟ།' },
  evYouTube: { en: 'Open on YouTube', bo: 'YouTube ནང་ཁ་ཕྱེ།' },
  evAbout: { en: 'About', bo: 'ངོ་སྤྲོད།' },
  evLinks: { en: 'Links', bo: 'འབྲེལ་ཐག' },
  evBack: { en: 'All events', bo: 'མཛད་སྒོ་ཡོངས།' },
  evTap: { en: 'Tap to read', bo: 'མནན་ནས་ཀློག' },
  evClick: { en: 'Click to read', bo: 'མནན་ནས་ཀློག' },
  evMore: { en: '+{n} more', bo: 'གཞན་ {n}' },
  evWalk: { en: 'Walking to the notice board', bo: 'གསལ་བསྒྲགས་པང་ལེབ་ལ་འགྲོ་བཞིན།' },
  evLiveHere: { en: 'Live now at this temple: {title}. The notice board has it.', bo: 'ད་ལྟ་གནས་འདིར་ཐད་གཏོང་། {title} གསལ་བསྒྲགས་པང་ལེབ་ལ་ལྟོས།' },

  dressTitle: { en: 'Dress', bo: 'གྱོན་ཆས།' },
  whoHeading: { en: 'Who', bo: 'སུ།' },
  whoMonk: { en: 'Monk', bo: 'གྲྭ་པ།' },
  whoMan: { en: 'Man', bo: 'སྐྱེས་པ།' },
  whoWoman: { en: 'Woman', bo: 'བུད་མེད།' },
  wearHeading: { en: 'Clothes', bo: 'གོས་ཆས།' },
  'dress-tibetan': { en: 'Tibetan robes', bo: 'བོད་ཀྱི་ཆོས་གོས།' },
  'dress-tibetan-sub': { en: 'Maroon and saffron', bo: 'སྨུག་པོ་དང་སེར་པོ།' },
  'dress-theravada': { en: 'Theravada robes', bo: 'གནས་བརྟན་པའི་ཆོས་གོས།' },
  'dress-theravada-sub': { en: 'Saffron, as in Thailand and Sri Lanka', bo: 'ཐའི་ལེན་དང་སིང་ག་གླིང་ལྟར་ངུར་སྨྲིག' },
  'dress-zen': { en: 'Zen robes', bo: 'ཇ་པན་གྱི་ཆོས་གོས།' },
  'dress-zen-sub': { en: 'Black, with a brown kesa, as in Japan', bo: 'ནག་པོ་དང་སྨུག་པོ། ཇ་པན་ལྟར།' },
  'dress-jeans': { en: 'Jeans and T-shirt', bo: 'ཇིན་དོར་དང་ཊི་ཤརཊ།' },
  'dress-jeans-sub': { en: 'Everyday clothes', bo: 'ཉིན་རེའི་གྱོན་ཆས།' },
  'dress-chuba': { en: 'Tibetan chuba', bo: 'ཕྱུ་པ།' },
  'dress-chuba-sub': { en: 'With a sash; a striped apron for women', bo: 'སྐ་རགས་དང་། བུད་མེད་ལ་པང་གདན།' },
  'dress-white': { en: 'Temple white', bo: 'དཀར་གོས།' },
  'dress-white-sub': { en: 'As lay devotees wear to the temple', bo: 'ཁྱིམ་པས་ལྷ་ཁང་དུ་གྱོན་པ་ལྟར།' },

  room: { en: 'Room', bo: 'ཁང་མིག' },
  rooms: { en: 'Temples and rooms', bo: 'ལྷ་ཁང་དང་ཁང་མིག' },
  roomsSub: { en: 'Each temple has several rooms, so a busy temple never feels crowded.', bo: 'ལྷ་ཁང་རེར་ཁང་མིག་མང་པོ་ཡོད།' },
  current: { en: 'Current', bo: 'ད་ལྟ།' },
  full: { en: 'Full', bo: 'ཁེངས་ཟིན།' },
  checking: { en: 'Checking', bo: 'བརྟག་བཞིན།' },
  refresh: { en: 'Refresh counts', bo: 'གྲངས་ཀ་གསར་བཅོས།' },
  visitors: { en: 'Here together', bo: 'མཉམ་དུ་ཡོད་མཁན།' },
  me: { en: 'Me', bo: 'ང་།' },
  exit: { en: 'Leave the temple', bo: 'ལྷ་ཁང་ནས་ཕྱིར་ཐོན།' },
  close: { en: 'Close', bo: 'ཁ་རྒྱག' },
  connecting: { en: 'Connecting to the temple', bo: 'ལྷ་ཁང་ལ་མཐུད་བཞིན།' },
  offline: { en: 'Offline — you can still practise alone', bo: 'དྲ་ཐག་མེད། རང་གཅིག་པུས་ཉམས་ལེན་བྱེད་ཆོག' },
  roomFull: { en: 'This room is full. Pick another room.', bo: 'ཁང་མིག་འདི་ཁེངས་ཟིན། ཁང་མིག་གཞན་ཞིག་འདེམས།' },

  exitTitle: { en: 'Did you rest well?', bo: 'བདེ་བར་ངལ་གསོ་བྱུང་ངམ།' },
  exitBody: { en: 'Sound and connection have ended.<br>Come back whenever you want to rest.', bo: 'སྒྲ་དང་འབྲེལ་མཐུད་མཇུག་རྫོགས།<br>ངལ་གསོ་འདོད་དུས་ཡང་བསྐྱར་ཕེབས།' },
  stayAgain: { en: 'Stay again', bo: 'ཡང་བསྐྱར་སྡོད།' },

  beadsCount: { en: 'this round', bo: 'སྐོར་འདིར།' },
  firstRound: { en: 'First round', bo: 'སྐོར་དང་པོ།' },
  roundsDone: { en: '{n} rounds complete', bo: 'སྐོར་ {n} རྫོགས།' },
  beadsHelp: { en: 'Grab and sweep to turn', bo: 'བཟུང་ནས་ཤུད་དེ་བགྲང་།' },
  fold: { en: 'Fold', bo: 'བསྡུ།' },
  autoplay: { en: 'Autoplay', bo: 'རང་འགུལ།' },
  pause: { en: 'Pause', bo: 'མཚམས་འཇོག' },
  soundFirst: { en: 'Turn on sound at the top first.', bo: 'ཐོག་མར་སྟེང་གི་སྒྲ་ཕྱེ།' },

  incenseQueue: { en: 'Walking to the incense burner', bo: 'སྤོས་ཕོར་གྱི་རྩར་འགྲོ་བཞིན།' },
  incenseLit: { en: 'Your incense is burning quietly here', bo: 'ཁྱེད་ཀྱི་སྤོས་འདིར་ཞི་བག་ཏུ་འབར་བཞིན།' },
  noCushion: { en: 'No free cushion found. Look around and try again.', bo: 'གདན་སྟོང་པ་མ་རྙེད། ཡང་བསྐྱར་ཚོད་ལྟ།' },

  account: { en: 'Account', bo: 'རྩིས་ཐོ།' },
  signIn: { en: 'Sign in', bo: 'ནང་འཛུལ།' },
  signInWhy: { en: 'Your WeBuddhist account. Optional.', bo: 'ཁྱེད་ཀྱི་ WeBuddhist རྩིས་ཐོ། རང་མོས་ཡིན།' },
  signInSub: { en: 'Use your WeBuddhist account, the same as on webuddhist.com. Signing in is optional: the temple is the same without it.', bo: 'webuddhist.com ཐོག་གི་ WeBuddhist རྩིས་ཐོ་དེ་ཉིད་བེད་སྤྱོད་གནང་། ནང་འཛུལ་ནི་རང་མོས་ཡིན། མ་བྱས་ཀྱང་ལྷ་ཁང་འདྲ་མཚུངས་ཡིན།' },
  withGoogle: { en: 'Continue with Google', bo: 'Google བརྒྱུད་ནས་མུ་མཐུད།' },
  withApple: { en: 'Continue with Apple', bo: 'Apple བརྒྱུད་ནས་མུ་མཐུད།' },
  or: { en: 'or', bo: 'ཡང་ན།' },
  firstName: { en: 'First name', bo: 'མིང་།' },
  lastName: { en: 'Last name', bo: 'རུས་མིང་།' },
  email: { en: 'Email', bo: 'གློག་འཕྲིན།' },
  password: { en: 'Password', bo: 'གསང་ཨང་།' },
  createAccount: { en: 'Create account', bo: 'རྩིས་ཐོ་གསར་བཟོ།' },
  newHere: { en: 'New here? Create an account', bo: 'གསར་པ་ཡིན་ནམ། རྩིས་ཐོ་གསར་བཟོ།' },
  haveAccount: { en: 'Have an account? Sign in', bo: 'རྩིས་ཐོ་ཡོད་དམ། ནང་འཛུལ།' },
  forgot: { en: 'Forgot password?', bo: 'གསང་ཨང་བརྗེད་སོང་ངམ།' },
  namesTitle: { en: 'Your name', bo: 'ཁྱེད་ཀྱི་མིང་།' },
  namesSub: { en: 'New to WeBuddhist? Add your name to finish making your account.', bo: 'WeBuddhist ལ་གསར་པ་ཡིན་ནམ། རྩིས་ཐོ་བཟོ་རྒྱུ་མཇུག་སྒྲིལ་བར་མིང་འབྲི།' },
  continue: { en: 'Continue', bo: 'མུ་མཐུད།' },
  back: { en: 'Back', bo: 'ཕྱིར་ལོག' },
  resetSent: { en: 'If {email} has an account, a link to set a new password is on its way.', bo: '{email} ལ་རྩིས་ཐོ་ཡོད་ན། གསང་ཨང་གསར་པ་སྒྲིག་པའི་འབྲེལ་ཐག་བཏང་ཡོད།' },
  signOut: { en: 'Sign out', bo: 'ཕྱིར་འབུད།' },
  signedIn: { en: 'Signed in', bo: 'ནང་འཛུལ་བྱས་ཟིན།' },
  signedInAs: { en: 'Signed in as {name}', bo: '{name} ཞེས་ནང་འཛུལ་བྱས་ཟིན།' },
  signedOut: { en: 'Signed out', bo: 'ཕྱིར་འབུད་ཟིན།' },
  authWrong: { en: 'That email and password don’t match.', bo: 'གློག་འཕྲིན་དང་གསང་ཨང་མི་མཐུན།' },
  authBadEmail: { en: 'That doesn’t look like an email address.', bo: 'གློག་འཕྲིན་ཁ་བྱང་འདི་ནོར་འདུག' },
  authNeedEmail: { en: 'Write your email first.', bo: 'ཐོག་མར་གློག་འཕྲིན་འབྲི།' },
  authNeedPassword: { en: 'Write your password.', bo: 'གསང་ཨང་འབྲི།' },
  authNeedName: { en: 'Write your first and last name.', bo: 'མིང་དང་རུས་མིང་འབྲི།' },
  authInUse: { en: 'There is already an account with this email. Sign in instead.', bo: 'གློག་འཕྲིན་འདིའི་རྩིས་ཐོ་ཡོད་ཟིན། ནང་འཛུལ་གནང་།' },
  authPasswordRule: { en: 'Use a password of 8 to 20 characters.', bo: 'གསང་ཨང་ལ་ཡིག་འབྲུ་ ༨ ནས་ ༢༠ བར་དགོས།' },
  authTooMany: { en: 'Too many tries. Wait a little and try again.', bo: 'ཚོད་ལྟ་མང་དྲགས། ཅུང་ཙམ་སྒུག་ནས་ཡང་བསྐྱར་ཚོད་ལྟ།' },
  authNetwork: { en: 'No connection. Check your network and try again.', bo: 'དྲ་ཐག་མེད། དྲ་བ་ལ་ལྟ་ནས་ཡང་བསྐྱར་ཚོད་ལྟ།' },
  authPopup: { en: 'The sign-in window was blocked. Allow pop-ups for this site and try again.', bo: 'ནང་འཛུལ་གྱི་སྒེའུ་ཁུང་བཀག་འདུག  pop-up ཆོག་མཆན་སྤྲད་ནས་ཡང་བསྐྱར་ཚོད་ལྟ།' },
  authOff: { en: 'This way of signing in isn’t available yet.', bo: 'ནང་འཛུལ་སྟངས་འདི་ད་དུང་མེད།' },
  authOtherWay: { en: 'This email signs in another way, with Google or Apple. Use that instead.', bo: 'གློག་འཕྲིན་འདི་ Google ཡང་ན་ Apple བརྒྱུད་ནས་ནང་འཛུལ་བྱེད། སྟངས་དེ་བེད་སྤྱོད་གནང་།' },
  authNoAccount: { en: 'No account uses this email. You can create one.', bo: 'གློག་འཕྲིན་འདི་བེད་སྤྱོད་མཁན་གྱི་རྩིས་ཐོ་མེད། གསར་བཟོ་བྱེད་ཆོག' },
  authUnverified: { en: 'This account’s email isn’t verified yet.', bo: 'རྩིས་ཐོ་འདིའི་གློག་འཕྲིན་ད་དུང་ར་སྤྲོད་བྱས་མེད།' },
  authUnavailable: { en: 'Signing in isn’t working right now. Try again in a little while.', bo: 'ད་ལྟ་ནང་འཛུལ་ཐུབ་ཀྱི་མི་འདུག ཅུང་ཙམ་རྗེས་སུ་ཡང་བསྐྱར་ཚོད་ལྟ།' },
  authFailed: { en: 'Couldn’t sign in. Try again.', bo: 'ནང་འཛུལ་མ་ཐུབ། ཡང་བསྐྱར་ཚོད་ལྟ།' },

  day: { en: 'Day', bo: 'ཉིན་མོ།' },
  night: { en: 'Night', bo: 'མཚན་མོ།' },
} satisfies Record<string, Record<Lang, string>>;

export type Key = keyof typeof STRINGS;

const saved = (() => {
  try { return localStorage.getItem('ritro.lang'); } catch { return null; }
})();
let lang: Lang = saved === 'bo' || saved === 'en' ? saved : navigator.language.startsWith('bo') ? 'bo' : 'en';
const listeners = new Set<() => void>();

export function getLang() { return lang; }
export function setLang(next: Lang) {
  lang = next;
  try { localStorage.setItem('ritro.lang', next); } catch { /* storage unavailable */ }
  applyDom();
  listeners.forEach((fn) => fn());
}
export function onLangChange(fn: () => void) { listeners.add(fn); }

export function t(key: Key, vars?: Record<string, string | number>) {
  let s: string = STRINGS[key][lang];
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, String(v));
  return s;
}
export function pick(b: { en: string; bo: string }) { return b[lang]; }

/** fill every [data-i18n] / [data-i18n-label] element in the document */
export function applyDom(root: ParentNode = document) {
  document.documentElement.lang = lang;
  document.title = t('title');
  root.querySelectorAll<HTMLElement>('[data-i18n]').forEach((el) => {
    el.innerHTML = t(el.dataset.i18n as Key);
  });
  root.querySelectorAll<HTMLElement>('[data-i18n-label]').forEach((el) => {
    const s = t(el.dataset.i18nLabel as Key);
    el.setAttribute('aria-label', s);
    el.title = s;
  });
}
