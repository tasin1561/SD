import { defineMessages } from '../define';

/**
 * The "easy pages" pieces: the "i" info button and the plain-words
 * explanations that moved off the page into a bubble. `[en, bn, hi]`.
 */
export const easy = defineMessages({
  'easy.close': ['Close', 'বন্ধ করুন', 'बंद करें'],
  'easy.guideTrigger': [
    'What does each choice do?',
    'কোনটা বাছলে কী হয়?',
    'हर विकल्प चुनने पर क्या होता है?',
  ],
  'easy.guideChosen': ['Chosen', 'বাছাই করা', 'चुना गया'],
  'easy.about': ['About: {title}', '{title} সম্পর্কে', '{title} के बारे में'],

  // ── Needs a person (/system-issues) ───────────────────────────────────
  'ezIssues.show': ['Show', 'দেখান', 'दिखाएँ'],
  'ezIssues.countsTitle': ['What the numbers mean', 'সংখ্যাগুলোর মানে', 'इन संख्याओं का मतलब'],
  'ezIssues.countsText': [
    'Open: problems that are still there.\nNobody on it: no one has pressed “I’m on it” yet.\nUrgent: high or critical problems. Do these first.\n\nPress a number to see only those.',
    'খোলা: যে সমস্যাগুলো এখনো আছে।\nকেউ দেখছে না: কেউ এখনো “আমি দেখছি” চাপেনি।\nজরুরি: বড় বা গুরুতর সমস্যা। এগুলো আগে করুন।\n\nশুধু সেগুলো দেখতে সংখ্যায় চাপ দিন।',
    'खुले: जो समस्याएँ अभी भी हैं।\nकोई नहीं देख रहा: अभी तक किसी ने “मैं देख रहा हूँ” नहीं दबाया।\nज़रूरी: बड़ी या गंभीर समस्याएँ। इन्हें पहले करें।\n\nसिर्फ़ वही देखने के लिए संख्या दबाएँ।',
  ],
  'ezIssues.onItTitle': ['“I’m on it”', '“আমি দেখছি”', '“मैं देख रहा हूँ”'],
  'ezIssues.onItText': [
    'Tells the team you are looking at this, so two people do not chase the same problem.\n\nIt does not close the problem. Some problems close by themselves when the job works again.',
    'টিমকে জানায় যে আপনি এটা দেখছেন, যাতে দুজন একই সমস্যার পেছনে না ছোটে।\n\nএতে সমস্যা বন্ধ হয় না। কাজটা আবার ঠিকমতো চললে কিছু সমস্যা নিজে থেকেই বন্ধ হয়ে যায়।',
    'टीम को बताता है कि आप इसे देख रहे हैं, ताकि दो लोग एक ही समस्या के पीछे न लगें।\n\nइससे समस्या बंद नहीं होती। काम फिर से ठीक चलने पर कुछ समस्याएँ अपने आप बंद हो जाती हैं।',
  ],
  'ezIssues.details': [
    'More about this problem',
    'এই সমস্যা সম্পর্কে আরও',
    'इस समस्या के बारे में और',
  ],
  'ezIssues.cameFrom': ['Came from', 'কোথা থেকে এসেছে', 'कहाँ से आई'],
  'ezIssues.firstSeenLabel': ['First seen', 'প্রথম দেখা', 'पहली बार दिखी'],
  'ezIssues.lastSeenLabel': ['Last seen', 'শেষ দেখা', 'आख़िरी बार दिखी'],
  'ezIssues.timesLabel': ['Happened', 'কতবার হয়েছে', 'कितनी बार हुई'],
  'ezIssues.sevCritical': ['Critical', 'গুরুতর', 'गंभीर'],
  'ezIssues.sevHigh': ['High', 'বড়', 'बड़ी'],
  'ezIssues.sevMedium': ['Medium', 'মাঝারি', 'मध्यम'],
  'ezIssues.sevLow': ['Low', 'ছোট', 'छोटी'],
  'ezIssues.closedLabel': ['Closed', 'বন্ধ', 'बंद'],
  'ezIssues.noneInFilter': [
    'None of these right now.',
    'এই মুহূর্তে এমন কিছু নেই।',
    'अभी ऐसी कोई नहीं है।',
  ],
  'ezIssues.showAllOpen': ['Show all open', 'সব খোলা দেখান', 'सभी खुली दिखाएँ'],
  'forceClose.one': ['Force close', 'জোর করে বন্ধ করুন', 'ज़बरदस्ती बंद करें'],
  'forceClose.title': [
    'Force close this issue?',
    'এই ইস্যু জোর করে বন্ধ করবেন?',
    'यह मुद्दा ज़बरदस्ती बंद करें?',
  ],
  'forceClose.text': [
    'Only this one is closed, without solving it. Others like it stay open, and new ones still appear.',
    'শুধু এটিই বন্ধ হবে, সমাধান ছাড়া। একই ধরনের অন্যগুলো খোলা থাকবে, নতুনগুলোও আসবে।',
    'सिर्फ़ यही बंद होगा, बिना हल हुए। इस जैसे बाकी खुले रहेंगे, और नए भी आते रहेंगे।',
  ],
  'forceClose.why': ['Why are you closing it?', 'কেন বন্ধ করছেন?', 'क्यों बंद कर रहे हैं?'],
  'ezIssues.showMore': [
    'Show more ({count} left)',
    'আরও দেখান ({count}টি বাকি)',
    'और दिखाएँ ({count} बाकी)',
  ],
  'ezIssues.receiveReturns': ['Receive returns', 'রিটার্ন গ্রহণ করুন', 'रिटर्न प्राप्त करें'],
  'ezIssues.openCourierWallets': [
    'Open courier wallets',
    'কুরিয়ার ওয়ালেট খুলুন',
    'कूरियर वॉलेट खोलें',
  ],

  // ── Call outcomes: what each one does, for the choice guide ──────────
  // Mirrors CallOutcomeMappingService (CC-2). If a rule changes there,
  // change the sentence here.
  'ezCall.jump': ['Go to outcome', 'ফলাফলে যান', 'नतीजे पर जाएँ'],
  'ezCall.guideConfirmed': [
    'Pick this when the customer says yes, they want the order.\nThe order is confirmed and goes to the warehouse to be packed.',
    'গ্রাহক হ্যাঁ বললে, অর্ডারটি চাইলে এটি বাছুন।\nঅর্ডার কনফার্ম হয় এবং প্যাক করার জন্য ওয়্যারহাউসে যায়।',
    'जब ग्राहक हाँ कहे कि उसे ऑर्डर चाहिए, तब यह चुनें।\nऑर्डर पक्का हो जाता है और पैक होने के लिए गोदाम जाता है।',
  ],
  'ezCall.guideDeclined': [
    'Pick this when the customer says they do not want it.\nThe order is cancelled. We do not call again.',
    'গ্রাহক না চাইলে এটি বাছুন।\nঅর্ডার বাতিল হয়। আমরা আর ফোন করি না।',
    'जब ग्राहक कहे कि उसे नहीं चाहिए, तब यह चुनें।\nऑर्डर रद्द हो जाता है। हम दोबारा फ़ोन नहीं करते।',
  ],
  'ezCall.guideWrongNumber': [
    'Pick this when the person who answered is not the customer.\nThe order is cancelled. We do not call again.',
    'যিনি ফোন ধরেছেন তিনি গ্রাহক না হলে এটি বাছুন।\nঅর্ডার বাতিল হয়। আমরা আর ফোন করি না।',
    'जब फ़ोन उठाने वाला ग्राहक न हो, तब यह चुनें।\nऑर्डर रद्द हो जाता है। हम दोबारा फ़ोन नहीं करते।',
  ],
  'ezCall.guideNoAnswer': [
    'Pick this when the phone rang and nobody picked up.\nWe call again later. After the last allowed try, the order is stopped or the client decides.',
    'ফোন বেজেছে কিন্তু কেউ ধরেনি, তখন এটি বাছুন।\nআমরা পরে আবার ফোন করি। শেষ সুযোগের পরে অর্ডার থেমে যায় অথবা ক্লায়েন্ট সিদ্ধান্ত নেন।',
    'जब घंटी बजी पर किसी ने फ़ोन नहीं उठाया, तब यह चुनें।\nहम बाद में फिर फ़ोन करते हैं। आख़िरी कोशिश के बाद ऑर्डर रुक जाता है या क्लाइंट तय करता है।',
  ],
  'ezCall.guideBusy': [
    'Pick this when the line was busy.\nWe call again a little later. After the last allowed try, the order is stopped or the client decides.',
    'লাইন ব্যস্ত থাকলে এটি বাছুন।\nআমরা একটু পরে আবার ফোন করি। শেষ সুযোগের পরে অর্ডার থেমে যায় অথবা ক্লায়েন্ট সিদ্ধান্ত নেন।',
    'जब लाइन व्यस्त हो, तब यह चुनें।\nहम थोड़ी देर बाद फिर फ़ोन करते हैं। आख़िरी कोशिश के बाद ऑर्डर रुक जाता है या क्लाइंट तय करता है।',
  ],
  'ezCall.guideVoicemail': [
    'Pick this when you left a voice message.\nWe call again later. After the last allowed try, the order is stopped or the client decides.',
    'আপনি ভয়েস মেসেজ রেখে এলে এটি বাছুন।\nআমরা পরে আবার ফোন করি। শেষ সুযোগের পরে অর্ডার থেমে যায় অথবা ক্লায়েন্ট সিদ্ধান্ত নেন।',
    'जब आपने वॉइस संदेश छोड़ा हो, तब यह चुनें।\nहम बाद में फिर फ़ोन करते हैं। आख़िरी कोशिश के बाद ऑर्डर रुक जाता है या क्लाइंट तय करता है।',
  ],
  'ezCall.guideCallback': [
    'Pick this when the customer asks you to call at another time. Set that time below.\nWe call again then. This does not use up a try.',
    'গ্রাহক অন্য সময়ে ফোন করতে বললে এটি বাছুন। নিচে সেই সময় দিন।\nআমরা তখন আবার ফোন করি। এতে কোনো সুযোগ খরচ হয় না।',
    'जब ग्राहक किसी और समय फ़ोन करने को कहे, तब यह चुनें। नीचे वह समय डालें।\nहम तब फिर फ़ोन करते हैं। इसमें कोई कोशिश ख़र्च नहीं होती।',
  ],
  'ezCall.guideTechnical': [
    'Pick this when the call dropped or the phone system failed.\nThe order goes straight back into the queue. This does not use up a try.',
    'কল কেটে গেলে বা ফোন সিস্টেমে সমস্যা হলে এটি বাছুন।\nঅর্ডার সরাসরি আবার কিউতে ফিরে যায়। এতে কোনো সুযোগ খরচ হয় না।',
    'जब कॉल कट जाए या फ़ोन सिस्टम में ख़राबी हो, तब यह चुनें।\nऑर्डर सीधे फिर कतार में चला जाता है। इसमें कोई कोशिश ख़र्च नहीं होती।',
  ],
  'ezCall.guideLanguage': [
    'Pick this when you and the customer could not understand each other.\nThe order goes back into the queue for another agent. This does not use up a try.',
    'আপনি আর গ্রাহক একে অপরের ভাষা বুঝতে না পারলে এটি বাছুন।\nঅর্ডার অন্য এজেন্টের জন্য আবার কিউতে ফিরে যায়। এতে কোনো সুযোগ খরচ হয় না।',
    'जब आप और ग्राहक एक-दूसरे की भाषा न समझ सकें, तब यह चुनें।\nऑर्डर दूसरे एजेंट के लिए फिर कतार में चला जाता है। इसमें कोई कोशिश ख़र्च नहीं होती।',
  ],
  'ezCall.guideSpoke': [
    'Pick this after you have phoned the customer. Write what they said in the box below.\nThe order itself does not change.',
    'গ্রাহককে ফোন করার পরে এটি বাছুন। তিনি কী বললেন তা নিচের ঘরে লিখুন।\nঅর্ডারে কোনো পরিবর্তন হয় না।',
    'ग्राहक को फ़ोन करने के बाद यह चुनें। उन्होंने क्या कहा, नीचे के खाने में लिखें।\nऑर्डर में कोई बदलाव नहीं होता।',
  ],

  // ── Call queue ────────────────────────────────────────────────────────
  'ezQueue.open': ['Open', 'খোলা', 'खुली'],
  'ezQueue.waiting': ['Waiting', 'অপেক্ষায়', 'इंतज़ार में'],
  'ezQueue.withAgent': ['With an agent', 'এজেন্টের কাছে', 'एजेंट के पास'],
  'ezQueue.finished': ['Finished', 'শেষ হয়েছে', 'पूरी हुई'],
  'ezQueue.expired': ['Timed out', 'সময় শেষ', 'समय निकल गया'],
  'ezQueue.all': ['All', 'সব', 'सभी'],
  'ezQueue.statusInfo': [
    'Open: every call still to be made, waiting or with an agent.\nWaiting: nobody has picked it up yet.\nWith an agent: an agent is holding it now.\nFinished: the call was made and an outcome was recorded.\nTimed out: an agent held it too long without calling, so it went back to waiting.\nAll: everything, finished ones included.',
    'খোলা: যে কলগুলো এখনো করা বাকি, অপেক্ষায় বা এজেন্টের কাছে।\nঅপেক্ষায়: এখনো কেউ নেয়নি।\nএজেন্টের কাছে: একজন এজেন্ট এখন এটি ধরে আছেন।\nশেষ হয়েছে: কল করা হয়েছে এবং ফলাফল লেখা হয়েছে।\nসময় শেষ: এজেন্ট কল না করে অনেকক্ষণ ধরে রেখেছিলেন, তাই এটি আবার অপেক্ষায় ফিরে গেছে।\nসব: সবকিছু, শেষ হওয়াগুলোসহ।',
    'खुली: वे सभी कॉल जो अभी करनी बाकी हैं, इंतज़ार में या एजेंट के पास।\nइंतज़ार में: अभी किसी ने नहीं ली।\nएजेंट के पास: एक एजेंट अभी इसे पकड़े हुए है।\nपूरी हुई: कॉल हो गई और नतीजा दर्ज हो गया।\nसमय निकल गया: एजेंट ने बिना कॉल किए बहुत देर रखी, इसलिए यह फिर इंतज़ार में चली गई।\nसभी: सब कुछ, पूरी हुई कॉल समेत।',
  ],

  // ── Awaiting confirmation ─────────────────────────────────────────────
  'ezAwaiting.sendInfo': [
    'Puts the chosen orders into the call queue.\nAn agent phones each customer, and the order is confirmed only if the customer says yes.',
    'বাছাই করা অর্ডারগুলো কল কিউতে যায়।\nএকজন এজেন্ট প্রতিটি গ্রাহককে ফোন করেন, এবং গ্রাহক হ্যাঁ বললে তবেই অর্ডার কনফার্ম হয়।',
    'चुने हुए ऑर्डर कॉल कतार में जाते हैं।\nएक एजेंट हर ग्राहक को फ़ोन करता है, और ग्राहक के हाँ कहने पर ही ऑर्डर पक्का होता है।',
  ],

  // ── Handover bench ────────────────────────────────────────────────────
  'ezHandover.countLabel': [
    'scanned this session',
    'এই সেশনে স্ক্যান হয়েছে',
    'इस सत्र में स्कैन हुए',
  ],
  'ezHandover.lastScan': ['Last scan', 'শেষ স্ক্যান', 'पिछला स्कैन'],
  'ezHandover.scanned': ['Scanned', 'স্ক্যান হয়েছে', 'स्कैन हुआ'],
  'ezHandover.dispatched': ['Dispatched', 'ডিসপ্যাচ হয়েছে', 'रवाना हुआ'],

  // ── Small shared labels ───────────────────────────────────────────────
  'manualPlacement.minutes': ['{n} min', '{n} মিনিট', '{n} मिनट'],
  'easy.hours': ['{n}h', '{n} ঘণ্টা', '{n} घंटे'],
  'easy.cod': ['COD', 'সিওডি', 'सीओडी'],
  'easy.waitingCount': ['{n} waiting', '{n}টি অপেক্ষায়', '{n} प्रतीक्षा में'],

  'easy.aboutThisList': ['About this list', 'এই তালিকা সম্পর্কে', 'इस सूची के बारे में'],
  'easy.yes': ['Yes', 'হ্যাঁ', 'हाँ'],
  'easy.no': ['No', 'না', 'नहीं'],
  'ezReceive.details': ['Receipt details', 'রিসিটের বিবরণ', 'रसीद का विवरण'],
  'easy.selectedCount': ['{n} selected', '{n}টি নির্বাচিত', '{n} चुने गए'],
  'easy.selectAll': ['Select all {n}', 'সব {n}টি নির্বাচন করুন', 'सभी {n} चुनें'],
  'easy.clearSelection': ['Clear selection', 'নির্বাচন মুছুন', 'चयन हटाएँ'],
  'easy.awb': ['AWB', 'এডব্লিউবি', 'एडब्ल्यूबी'],

  // ── Needs attention (/nsa) ────────────────────────────────────────────
  'ezNsa.night1': ['1st night', '1ম রাত', 'पहली रात'],
  'ezNsa.night2': ['2nd night', '2য় রাত', 'दूसरी रात'],
  'ezNsa.night3': ['3rd night or more', '3য় রাত বা বেশি', 'तीसरी रात या ज़्यादा'],
  'ezNsa.call': ['Call {phone}', '{phone} নম্বরে কল করুন', '{phone} पर कॉल करें'],
  'ezNsa.ask': ['Ask the courier', 'কুরিয়ারকে জিজ্ঞেস করুন', 'कूरियर से पूछें'],
  'ezNsa.askInfo': [
    'Opens one ticket about this parcel. The client can see it too.',
    'এই পার্সেল নিয়ে একটি টিকিট খোলে। ক্লায়েন্টও এটি দেখতে পান।',
    'इस पार्सल पर एक टिकट खुलता है। क्लाइंट भी इसे देख सकता है।',
  ],
  'ezNsa.askMessage': ['Message to the courier', 'কুরিয়ারকে বার্তা', 'कूरियर को संदेश'],
  'ezNsa.askHint': [
    'Already written for you. Change it only if you need to.',
    'আপনার জন্য লেখা আছে। দরকার হলেই বদলান।',
    'आपके लिए लिखा हुआ है। ज़रूरत हो तभी बदलें।',
  ],
  'ezNsa.askSend': ['Open the ticket', 'টিকিট খুলুন', 'टिकट खोलें'],
  'ezNsa.askSending': ['Opening…', 'খোলা হচ্ছে…', 'खुल रहा है…'],
  'ezNsa.askedAuto': [
    '{number} opened and queued for the courier.',
    '{number} খোলা হয়েছে, কুরিয়ারের জন্য সারিতে আছে।',
    '{number} खुल गया और कूरियर के लिए कतार में है।',
  ],
  'ezNsa.askedManual': [
    '{number} opened. It is not sent by itself: open the ticket and send it to the courier.',
    '{number} খোলা হয়েছে। এটি নিজে থেকে যায় না: টিকিট খুলে কুরিয়ারকে পাঠান।',
    '{number} खुल गया। यह अपने आप नहीं जाता: टिकट खोलकर कूरियर को भेजें।',
  ],
  'ezNsa.askExisting': [
    '{number} is already open for this parcel.',
    'এই পার্সেলের জন্য {number} আগেই খোলা আছে।',
    'इस पार्सल के लिए {number} पहले से खुला है।',
  ],
  'ezNsa.openTicket': ['Open {number}', '{number} দেখুন', '{number} देखें'],
  'ezNsa.latest': ['Latest from courier', 'কুরিয়ারের সর্বশেষ', 'कूरियर से ताज़ा'],
  'ezNsa.latestTitle': [
    'Latest from courier: {awb}',
    'কুরিয়ারের সর্বশেষ: {awb}',
    'कूरियर से ताज़ा: {awb}',
  ],
  'ezNsa.latestInfo': [
    'Read from the courier just now, newest first. If the parcel has moved, the order updates by itself.',
    'এইমাত্র কুরিয়ার থেকে পড়া, নতুনটি আগে। পার্সেল এগোলে অর্ডার নিজে থেকেই আপডেট হয়।',
    'अभी कूरियर से पढ़ा गया, नया पहले। पार्सल आगे बढ़ा हो तो ऑर्डर अपने आप अपडेट होता है।',
  ],
  'ezNsa.latestNone': [
    'The courier sent back no scans for this parcel.',
    'কুরিয়ার এই পার্সেলের কোনো স্ক্যান দেয়নি।',
    'कूरियर ने इस पार्सल का कोई स्कैन नहीं दिया।',
  ],
  'ezNsa.latestUnasked': [
    'This courier could not be asked just now.',
    'এখন এই কুরিয়ারকে জিজ্ঞেস করা যায়নি।',
    'अभी इस कूरियर से पूछा नहीं जा सका।',
  ],
  'ezNsa.close': ['Close', 'বন্ধ করুন', 'बंद करें'],
  'ezNsa.writeResult': ['Write the result', 'ফলাফল লিখুন', 'नतीजा लिखें'],
  'ezNsa.picks': ['Quick results', 'দ্রুত ফলাফল', 'झटपट नतीजे'],
  'ezNsa.pickTomorrow': [
    'Courier says it comes tomorrow',
    'কুরিয়ার বলেছে কাল আসবে',
    'कूरियर ने कहा कल आएगा',
  ],
  'ezNsa.pickNoAnswer': [
    'Courier did not answer',
    'কুরিয়ার উত্তর দেয়নি',
    'कूरियर ने जवाब नहीं दिया',
  ],
  'ezNsa.pickArrived': [
    'Customer says it arrived',
    'গ্রাহক বলেছেন পেয়েছেন',
    'ग्राहक ने कहा मिल गया',
  ],
  'ezNsa.pickCustomerWaits': [
    'Customer still wants it',
    'গ্রাহক এখনও চান',
    'ग्राहक को अब भी चाहिए',
  ],
  'ezNsa.pickCustomerNo': ['Customer does not want it', 'গ্রাহক আর চান না', 'ग्राहक को नहीं चाहिए'],
  'ezNsa.guidePhone': [
    'Calls the customer. Ask if the rider came or called.',
    'গ্রাহককে কল করে। রাইডার এসেছিল বা ফোন করেছিল কি না জিজ্ঞেস করুন।',
    'ग्राहक को कॉल करता है। पूछें कि राइडर आया या फ़ोन किया था।',
  ],
  'ezNsa.guideLatest': [
    'Reads the newest scans from the courier right now. Changes nothing.',
    'এখনই কুরিয়ারের নতুন স্ক্যান পড়ে। কিছু বদলায় না।',
    'अभी कूरियर के नए स्कैन पढ़ता है। कुछ नहीं बदलता।',
  ],
  'ezNsa.guideAsk': [
    'Opens a ticket asking the courier where the parcel is. One per parcel, and it marks you as chasing.',
    'পার্সেল কোথায় তা জানতে কুরিয়ারের টিকিট খোলে। প্রতি পার্সেলে একটি, আর আপনাকে দায়িত্বে দেখায়।',
    'पार्सल कहाँ है यह पूछने का टिकट खोलता है। हर पार्सल पर एक, और आपको ज़िम्मेदार दिखाता है।',
  ],
  'ezNsa.guideTake': [
    'Shows the team you have taken it, and saves what you found.',
    'টিমকে দেখায় আপনি এটি নিয়েছেন, আর যা জেনেছেন তা রাখে।',
    'टीम को दिखाता है कि आपने इसे लिया है, और जो पता चला वह सहेजता है।',
  ],
  'ezNsa.guideNext': ['Try again or send back', 'আবার চেষ্টা বা ফেরত', 'दोबारा कोशिश या वापसी'],
  'ezNsa.guideNextText': [
    'Not here: the courier refuses both while the parcel is out for delivery. Once it reports a failed try, use Failed deliveries.',
    'এখানে নয়: পার্সেল ডেলিভারিতে থাকলে কুরিয়ার দুটোই নেয় না। ব্যর্থ চেষ্টা জানালে ব্যর্থ ডেলিভারি পাতা ব্যবহার করুন।',
    'यहाँ नहीं: पार्सल डिलीवरी पर हो तो कूरियर दोनों मना करता है। असफल कोशिश बताने पर असफल डिलीवरी पेज इस्तेमाल करें।',
  ],
  'ezNsa.outSince': ['Out since', 'বাইরে আছে', 'बाहर है, तारीख'],
  'ezNsa.nightInfo': [
    'How many evenings the parcel has been out for delivery without being delivered.\n\n1st night: it went out today and did not arrive.\n2nd night: still out a day later.\n3rd night or more: chase these first.\n\nCounted from the first day it went out. It starts again only after the courier reports a failed try.',
    'পার্সেলটি ডেলিভারির জন্য বেরিয়ে কত সন্ধ্যা ধরে পৌঁছায়নি।\n\n1ম রাত: আজ বেরিয়েছে, পৌঁছায়নি।\n2য় রাত: এক দিন পরও বাইরে।\n3য় রাত বা বেশি: এগুলো আগে দেখুন।\n\nপ্রথম যেদিন বেরিয়েছে সেদিন থেকে গোনা হয়। কুরিয়ার ব্যর্থ চেষ্টা জানালে তবেই আবার শুরু হয়।',
    'पार्सल डिलीवरी के लिए निकलकर कितनी शामों से नहीं पहुँचा।\n\nपहली रात: आज निकला, नहीं पहुँचा।\nदूसरी रात: एक दिन बाद भी बाहर।\nतीसरी रात या ज़्यादा: इन्हें पहले देखें।\n\nपहली बार निकलने के दिन से गिना जाता है। कूरियर असफल कोशिश बताए तभी फिर से शुरू होता है।',
  ],

  // ── Failed deliveries (/delivery-actions) ─────────────────────────────
  'ezDelivery.shown': ['{n} shown', '{n}টি দেখানো হচ্ছে', '{n} दिख रहे हैं'],
  'ezDelivery.ndrTitle': [
    'Running out on Delhivery',
    'Delhivery-তে সুযোগ শেষ হয়ে আসছে',
    'Delhivery पर मौके खत्म हो रहे हैं',
  ],
  'ndrAct.whatToDo': ['What to do', 'কী করবেন', 'क्या करें'],
  'ndrAct.guideTitle': ['What each button does', 'কোন বাটন কী করে', 'कौन सा बटन क्या करता है'],
  'ndrAct.guidePhone': ['The phone number', 'ফোন নম্বর', 'फ़ोन नंबर'],
  'ndrAct.guidePhoneText': [
    'Opens a call to the customer on this device. Nothing is sent to the courier. Always do this first.',
    'এই ডিভাইস থেকে গ্রাহককে কল করে। কুরিয়ারের কাছে কিছু যায় না। সবসময় আগে এটি করুন।',
    'इस डिवाइस से ग्राहक को कॉल करता है। कूरियर को कुछ नहीं जाता। हमेशा पहले यही करें।',
  ],
  'ndrAct.guideTryText': [
    'Asks the courier to bring the parcel to the customer once more. Works after the 1st or 2nd failed try; after the 3rd, Delhivery refuses. Best sent after 9 PM India time.',
    'কুরিয়ারকে আরেকবার গ্রাহকের কাছে পার্সেল নিতে বলে। 1ম বা 2য় ব্যর্থ চেষ্টার পর কাজ করে; 3য়টির পর Delhivery নেয় না। ভারতের রাত 9টার পর পাঠানো ভালো।',
    'कूरियर से पार्सल एक बार और ग्राहक तक ले जाने को कहता है। पहली या दूसरी असफल कोशिश के बाद काम करता है; तीसरी के बाद Delhivery मना कर देता है। भारत के रात 9 बजे के बाद भेजना बेहतर है।',
  ],
  'ndrAct.guideFixText': [
    'Sends the corrected name, phone or address to the courier. It does not ask for another try, so press Try delivery again after it. Our own order keeps the old address.',
    'সঠিক নাম, ফোন বা ঠিকানা কুরিয়ারকে পাঠায়। এতে আবার চেষ্টা চাওয়া হয় না, তাই এরপর "আবার ডেলিভারি চেষ্টা" চাপুন। আমাদের অর্ডারে পুরনো ঠিকানাই থাকে।',
    'सही नाम, फ़ोन या पता कूरियर को भेजता है। इससे दोबारा कोशिश नहीं माँगी जाती, इसलिए इसके बाद "दोबारा डिलीवरी कराएँ" दबाएँ। हमारे ऑर्डर में पुराना पता ही रहता है।',
  ],
  'ndrAct.guideBackText': [
    'Tells the courier to stop and return the parcel to our warehouse. The client pays the return fee, and it is hard to undo. Only when the customer does not want it.',
    'কুরিয়ারকে থামতে ও পার্সেল আমাদের গুদামে ফেরত দিতে বলে। ক্লায়েন্টের রিটার্ন ফি লাগে, আর এটি ফেরানো কঠিন। শুধু গ্রাহক না চাইলে।',
    'कूरियर से रुकने और पार्सल हमारे गोदाम लौटाने को कहता है। क्लाइंट को रिटर्न शुल्क लगता है, और इसे पलटना मुश्किल है। सिर्फ़ तब जब ग्राहक को नहीं चाहिए।',
  ],
  'ndrAct.fixIntro': [
    'This is what the courier has. Change only what is wrong; only your changes are sent. The courier refuses changes once the parcel is out for delivery or finished.',
    'কুরিয়ারের কাছে এই তথ্য আছে। যা ভুল শুধু তা বদলান; শুধু আপনার বদলানো অংশই পাঠানো হয়। পার্সেল ডেলিভারিতে বেরিয়ে গেলে বা শেষ হলে কুরিয়ার বদল নেয় না।',
    'कूरियर के पास यह जानकारी है। सिर्फ़ जो गलत है वही बदलें; सिर्फ़ आपके बदलाव भेजे जाते हैं। पार्सल डिलीवरी पर निकल जाने या पूरा होने के बाद कूरियर बदलाव नहीं लेता।',
  ],
  'ndrAct.fixBefore': ['Before: {value}', 'আগে ছিল: {value}', 'पहले था: {value}'],
  'ndrAct.fixFixed': [
    'Cannot be changed here: {place}',
    'এখানে বদলানো যায় না: {place}',
    'यहाँ नहीं बदला जा सकता: {place}',
  ],
  'ndrAct.fixUnread': [
    'The current details could not be read. Fill only what you want to change.',
    'বর্তমান তথ্য পড়া যায়নি। যা বদলাতে চান শুধু তা লিখুন।',
    'मौजूदा जानकारी पढ़ी नहीं जा सकी। जो बदलना है सिर्फ़ वही भरें।',
  ],
  'ndrAct.fixCorrected': [
    'Already corrected with the courier: {fields}. The boxes below show the details as first booked. Last corrected',
    'কুরিয়ারের কাছে আগেই সংশোধন করা হয়েছে: {fields}। নিচের ঘরে প্রথম বুকিংয়ের তথ্য দেখানো হচ্ছে। শেষ সংশোধন',
    'कूरियर के पास पहले ही सुधारा गया: {fields}। नीचे पहली बुकिंग वाली जानकारी है। आखिरी सुधार',
  ],
  'ndrAct.notAccepted': [
    'The courier did not accept this.',
    'কুরিয়ার এটি গ্রহণ করেনি।',
    'कूरियर ने इसे स्वीकार नहीं किया।',
  ],
  'ndrAct.adviceUnavailable': [
    'Call the customer, agree a time, then ask for another try.',
    'গ্রাহককে কল করে সময় ঠিক করুন, তারপর আবার চেষ্টা করতে বলুন।',
    'ग्राहक को कॉल करके समय तय करें, फिर दोबारा कोशिश के लिए कहें।',
  ],
  'ndrAct.adviceRefused': [
    'Call the customer. If they still want it, try again. If not, send it back.',
    'গ্রাহককে কল করুন। চাইলে আবার চেষ্টা করুন, না চাইলে ফেরত আনুন।',
    'ग्राहक को कॉल करें। अगर चाहिए तो दोबारा कोशिश करें, नहीं तो वापस मँगाएँ।',
  ],
  'ndrAct.adviceAddress': [
    'Call the customer, correct the address, then ask for another try.',
    'গ্রাহককে কল করে ঠিকানা ঠিক করুন, তারপর আবার চেষ্টা করতে বলুন।',
    'ग्राहक को कॉल करके पता ठीक करें, फिर दोबारा कोशिश के लिए कहें।',
  ],
  'ndrAct.adviceNoTries': [
    'All tries are used. Call the customer; if they want it, open the order and raise a ticket today.',
    'সব চেষ্টা শেষ। গ্রাহককে কল করুন; তিনি চাইলে আজই অর্ডার খুলে টিকিট করুন।',
    'सभी कोशिशें हो चुकीं। ग्राहक को कॉल करें; उन्हें चाहिए तो आज ही ऑर्डर खोलकर टिकट बनाएँ।',
  ],
  'ndrAct.callAria': ['Call {name}', '{name}-কে কল করুন', '{name} को कॉल करें'],
  'ndrAct.tryAgain': ['Try delivery again', 'আবার ডেলিভারি চেষ্টা', 'दोबारा डिलीवरी कराएँ'],
  'ndrAct.tryAgainTitle': [
    'Ask the courier to deliver again?',
    'কুরিয়ারকে আবার ডেলিভারি করতে বলবেন?',
    'कूरियर से दोबारा डिलीवरी के लिए कहें?',
  ],
  'ndrAct.tryAgainText': [
    'Call the customer first, so somebody is home. The courier confirms later. Delhivery takes these best after 9 PM India time and refuses once its tries are used up.',
    'আগে গ্রাহককে কল করুন, যাতে কেউ বাড়িতে থাকেন। কুরিয়ার পরে নিশ্চিত করবে। Delhivery ভারতের রাত 9টার পর এগুলো ভালো নেয়, আর চেষ্টা শেষ হলে নেয় না।',
    'पहले ग्राहक को कॉल करें, ताकि घर पर कोई हो। कूरियर बाद में पुष्टि करेगा। Delhivery इन्हें भारत के रात 9 बजे के बाद बेहतर लेता है, और कोशिशें खत्म होने पर मना कर देता है।',
  ],
  'ndrAct.retrySent': [
    'Sent. The courier confirms later.',
    'পাঠানো হয়েছে। কুরিয়ার পরে নিশ্চিত করবে।',
    'भेज दिया गया। कूरियर बाद में पुष्टि करेगा।',
  ],
  'ndrAct.retryAsked': [
    'Another try asked:',
    'আবার চেষ্টা চাওয়া হয়েছে:',
    'दोबारा कोशिश माँगी गई:',
  ],
  'ndrAct.retryFailed': [
    'The courier did not accept the last ask:',
    'কুরিয়ার শেষ অনুরোধ নেয়নি:',
    'कूरियर ने पिछला अनुरोध नहीं माना:',
  ],
  'ndrAct.fix': ['Fix address or phone', 'ঠিকানা বা ফোন ঠিক করুন', 'पता या फ़ोन ठीक करें'],
  'ndrAct.sendBack': ['Send it back', 'ফেরত আনুন', 'वापस मँगाएँ'],
  'ndrAct.sendBackTitle': [
    'Bring this parcel back?',
    'এই পার্সেল ফেরত আনবেন?',
    'यह पार्सल वापस मँगाएँ?',
  ],
  'ndrAct.sendBackText': [
    'The courier stops trying and returns it to the warehouse. The client pays the return fee. Do this only when the customer does not want it.',
    'কুরিয়ার আর চেষ্টা করবে না, পার্সেল গুদামে ফেরত আসবে। ক্লায়েন্টের রিটার্ন ফি লাগবে। গ্রাহক না চাইলে তবেই করুন।',
    'कूरियर कोशिश बंद करके इसे गोदाम लौटा देगा। क्लाइंट को रिटर्न शुल्क लगेगा। तभी करें जब ग्राहक को यह नहीं चाहिए।',
  ],
  'ndrAct.backSent': [
    'Asked. It comes back once the courier scans it.',
    'বলা হয়েছে। কুরিয়ার স্ক্যান করলে ফেরত আসবে।',
    'कह दिया गया। कूरियर के स्कैन के बाद यह लौटेगा।',
  ],
  'ezDelivery.ndrInfo': [
    "Parcels on Delhivery's NDR panel with the last delivery attempt left, or the NDR deadline today or tomorrow. Act on them before the parcel goes back: call the customer, or approve a re-attempt in the list below.\n\nRead from Delhivery's panel, so it is as fresh as the last read shown on each row. Nothing here changes the parcel.",
    'Delhivery-র NDR প্যানেলে যে পার্সেলগুলোর শেষ ডেলিভারি চেষ্টা বাকি, বা NDR-এর শেষ সময় আজ বা কাল। পার্সেল ফেরত যাওয়ার আগে ব্যবস্থা নিন: গ্রাহককে কল করুন, বা নিচের তালিকায় আবার চেষ্টার অনুমোদন দিন।\n\nDelhivery-র প্যানেল থেকে পড়া, তাই প্রতিটি সারিতে দেখানো শেষ পড়ার সময় পর্যন্ত হালনাগাদ। এখানে কিছুই পার্সেল বদলায় না।',
    'Delhivery के NDR पैनल पर वे पार्सल जिनका आख़िरी डिलीवरी प्रयास बचा है, या NDR की समय-सीमा आज या कल है। पार्सल लौटने से पहले कदम उठाएँ: ग्राहक को कॉल करें, या नीचे की सूची में दोबारा प्रयास मंज़ूर करें।\n\nDelhivery के पैनल से पढ़ा गया, इसलिए हर पंक्ति पर दिखाए आख़िरी पढ़ने के समय जितना ताज़ा है। यहाँ कुछ भी पार्सल नहीं बदलता।',
  ],
  'ezDelivery.ndrNone': [
    'Nothing is running out on Delhivery.',
    'Delhivery-তে কিছুই শেষ হয়ে আসছে না।',
    'Delhivery पर कुछ भी खत्म नहीं हो रहा।',
  ],
  'ezDelivery.ndrCouldNotRead': [
    "Could not read Delhivery's NDR facts.",
    'Delhivery-র NDR তথ্য পড়া যায়নি।',
    'Delhivery के NDR तथ्य नहीं पढ़े जा सके।',
  ],
  'ezDelivery.ndrLast': [
    'Last attempt left · {failed}/{max} failed',
    'শেষ চেষ্টা বাকি · {failed}/{max} ব্যর্থ',
    'आख़िरी प्रयास बचा · {failed}/{max} विफल',
  ],
  'ezDelivery.ndrDeadlineToday': ['Deadline today', 'শেষ সময় আজ', 'समय-सीमा आज'],
  'ezDelivery.ndrDeadlineTomorrow': ['Deadline tomorrow', 'শেষ সময় কাল', 'समय-सीमा कल'],
  'ezDelivery.ndrRemarkNotVerified': [
    'Remark not verified',
    'মন্তব্য যাচাই হয়নি',
    'टिप्पणी सत्यापित नहीं',
  ],
  'ezDelivery.ndrRead': [
    'Read {ago} ago from Delhivery',
    '{ago} আগে Delhivery থেকে পড়া',
    '{ago} पहले Delhivery से पढ़ा',
  ],
  'ezDelivery.ndrInQueue': [
    'Waiting on a decision below',
    'নিচে সিদ্ধান্তের অপেক্ষায়',
    'नीचे फ़ैसले की प्रतीक्षा में',
  ],
  'ezDelivery.ndrColParcel': ['Order', 'অর্ডার', 'ऑर्डर'],
  'ezDelivery.ndrColState': ['Delhivery says', 'Delhivery বলছে', 'Delhivery कहता है'],
  'ezDelivery.ndrColReason': ['Why it failed', 'কেন ব্যর্থ', 'क्यों विफल'],
  'ezDelivery.stPending': ['Waiting', 'অপেক্ষায়', 'प्रतीक्षा में'],
  'ezDelivery.stApproved': ['Approved', 'অনুমোদিত', 'स्वीकृत'],
  'ezDelivery.stExecuted': ['Sent', 'পাঠানো হয়েছে', 'भेजा गया'],
  'ezDelivery.stFailed': ['Failed', 'ব্যর্থ', 'विफल'],
  'ezDelivery.stRejected': ['Declined', 'প্রত্যাখ্যাত', 'अस्वीकृत'],
  'ezDelivery.stExpired': ['Timed out', 'সময় শেষ', 'समय निकल गया'],
  'ezDelivery.isPending': [
    'Nobody has decided yet.',
    'এখনো কেউ সিদ্ধান্ত নেননি।',
    'अभी किसी ने फ़ैसला नहीं किया।',
  ],
  'ezDelivery.isApproved': [
    'Approved. The action has not finished yet.',
    'অনুমোদিত। কাজটি এখনো শেষ হয়নি।',
    'स्वीकृत। काम अभी पूरा नहीं हुआ।',
  ],
  'ezDelivery.isExecuted': [
    'Approved and sent: it reached the courier, or the call queue.',
    'অনুমোদিত এবং পাঠানো হয়েছে: এটি কুরিয়ার বা কল কিউতে পৌঁছেছে।',
    'स्वीकृत और भेजा गया: यह कूरियर या कॉल कतार तक पहुँच गया।',
  ],
  'ezDelivery.isFailed': [
    'Approved, but the courier refused it. The reason is shown in red.',
    'অনুমোদিত, কিন্তু কুরিয়ার তা নেয়নি। কারণ লাল রঙে দেখানো আছে।',
    'स्वीकृत, पर कूरियर ने मना कर दिया। कारण लाल रंग में दिखता है।',
  ],
  'ezDelivery.isRejected': [
    'Declined. The client sees the reason.',
    'প্রত্যাখ্যাত। ক্লায়েন্ট কারণটি দেখতে পান।',
    'अस्वीकृत। क्लाइंट को कारण दिखता है।',
  ],
  'ezDelivery.isExpired': [
    'The client did not decide in time, so the request closed by itself.',
    'ক্লায়েন্ট সময়মতো সিদ্ধান্ত নেননি, তাই অনুরোধটি নিজে থেকেই বন্ধ হয়েছে।',
    'क्लाइंट ने समय पर फ़ैसला नहीं किया, इसलिए अनुरोध अपने आप बंद हो गया।',
  ],
  'ezDelivery.doReattempt': [
    'Reaches the courier. A van goes out to try the delivery again.',
    'কুরিয়ারের কাছে যায়। ডেলিভারির জন্য আবার একটি ভ্যান বের হয়।',
    'कूरियर तक जाता है। डिलीवरी के लिए फिर से एक वैन निकलती है।',
  ],
  'ezDelivery.doReturn': [
    'Reaches the courier. The parcel comes back to us and the sale ends.',
    'কুরিয়ারের কাছে যায়। পার্সেলটি আমাদের কাছে ফিরে আসে এবং বিক্রি শেষ হয়।',
    'कूरियर तक जाता है। पार्सल हमारे पास लौटता है और बिक्री समाप्त हो जाती है।',
  ],

  // ── Warehouse hub (/warehouse) ────────────────────────────────────────
  'ezWh.returns': ['Returns (RTO)', 'রিটার্ন (RTO)', 'वापसी (RTO)'],

  // ── Tickets (/tickets/[id]) ───────────────────────────────────────────
  'ezTicket.helpRefund': [
    'We agree with the client and pay them back. You type the amount, and it is added to the client’s wallet when you save the decision.',
    'আমরা ক্লায়েন্টের সঙ্গে একমত এবং টাকা ফেরত দিই। আপনি পরিমাণ লিখবেন, এবং সিদ্ধান্ত সেভ করলে তা ক্লায়েন্টের ওয়ালেটে যোগ হবে।',
    'हम क्लाइंट से सहमत हैं और पैसे लौटाते हैं। आप रकम लिखते हैं, और फ़ैसला सेव करने पर वह क्लाइंट के वॉलेट में जुड़ जाती है।',
  ],
  'ezTicket.helpReturned': [
    'The goods were sent back to the client. No money is paid.',
    'পণ্য ক্লায়েন্টের কাছে ফেরত পাঠানো হয়েছে। কোনো টাকা দেওয়া হয় না।',
    'सामान क्लाइंट को वापस भेज दिया गया। कोई पैसा नहीं दिया जाता।',
  ],
  'ezTicket.helpWriteOff': [
    'The client agreed to take the loss. No money is paid and nothing goes back.',
    'ক্লায়েন্ট ক্ষতি মেনে নিয়েছেন। কোনো টাকা দেওয়া হয় না এবং কিছু ফেরত যায় না।',
    'क्लाइंट ने नुकसान मान लिया। कोई पैसा नहीं दिया जाता और कुछ वापस नहीं जाता।',
  ],
  'ezTicket.helpRejected': [
    'We do not agree with the claim. The ticket closes with no refund.',
    'আমরা দাবিটির সঙ্গে একমত নই। টিকিটটি কোনো রিফান্ড ছাড়াই বন্ধ হয়।',
    'हम दावे से सहमत नहीं हैं। टिकट बिना रिफ़ंड के बंद होता है।',
  ],

  // ── Stock adjustments (/inventory/adjustments) ────────────────────────
  'ezAdjust.reason.COUNTING_ERROR': ['Counting error', 'গণনার ভুল', 'गिनती की गलती'],
  'ezAdjust.reason.DAMAGED_IN_WAREHOUSE': [
    'Damaged in the warehouse',
    'ওয়্যারহাউসে নষ্ট হয়েছে',
    'वेयरहाउस में खराब हुआ',
  ],
  'ezAdjust.reason.DAMAGED_ON_ARRIVAL': [
    'Damaged on arrival',
    'পৌঁছানোর সময় নষ্ট ছিল',
    'पहुँचने पर खराब था',
  ],
  'ezAdjust.reason.LOST': ['Lost', 'হারিয়ে গেছে', 'खो गया'],
  'ezAdjust.reason.FOUND_EXTRA': ['Found extra', 'বাড়তি পাওয়া গেছে', 'अतिरिक्त मिला'],
  'ezAdjust.reason.EXPIRED': ['Expired', 'মেয়াদ শেষ', 'समय-सीमा समाप्त'],
  'ezAdjust.reason.RECALLED': ['Recalled', 'ফেরত ডাকা হয়েছে', 'वापस बुलाया गया'],
  'ezAdjust.reason.RETURNED_TO_SELLER': [
    'Returned to the client',
    'ক্লায়েন্টকে ফেরত দেওয়া হয়েছে',
    'क्लाइंट को लौटाया गया',
  ],
  'ezAdjust.reason.OTHER': ['Other', 'অন্যান্য', 'अन्य'],

  // ── Capacity (/system/capacity) ───────────────────────────────────────
  'ezCapacity.of': ['of {n} {unit}', '{n} {unit}-এর মধ্যে', '{n} {unit} में से'],

  // ── Withdrawals (/withdrawals) ────────────────────────────────────────
  'ezWithdraw.helpPaid': [
    'Use this after the money has been sent and the remittance is recorded. It only links this request to that remittance and closes it. No money moves here.',
    'টাকা পাঠানো এবং রেমিট্যান্স রেকর্ড করার পরে এটি ব্যবহার করুন। এটি শুধু এই অনুরোধকে সেই রেমিট্যান্সের সঙ্গে যুক্ত করে বন্ধ করে। এখানে কোনো টাকা সরে না।',
    'पैसे भेजने और रेमिटेंस दर्ज करने के बाद इसे इस्तेमाल करें। यह केवल इस अनुरोध को उस रेमिटेंस से जोड़कर बंद करता है। यहाँ कोई पैसा नहीं चलता।',
  ],
  'ezWithdraw.helpReject': [
    'The request is closed without paying. The client sees your reason, and the amount is free in their wallet again.',
    'টাকা না দিয়েই অনুরোধটি বন্ধ হয়। ক্লায়েন্ট আপনার কারণটি দেখতে পান, এবং পরিমাণটি তাদের ওয়ালেটে আবার মুক্ত হয়।',
    'अनुरोध बिना भुगतान के बंद होता है। क्लाइंट को आपका कारण दिखता है, और रकम उनके वॉलेट में फिर से उपलब्ध हो जाती है।',
  ],

  // ── Money screens ─────────────────────────────────────────────────────
  'ezMoney.account': ['{n} account', '{n}টি অ্যাকাউন্ট', '{n} खाता'],
  'ezMoney.accounts': ['{n} accounts', '{n}টি অ্যাকাউন্ট', '{n} खाते'],

  // ── Manual placement (/manual-placement) ──────────────────────────────
  'ezPlacement.whyInfo': [
    'Why no connected courier took this parcel. The courier’s own words, when there are any, are shown under the reason.',
    'কোনো সংযুক্ত কুরিয়ার কেন এই পার্সেল নেয়নি। কুরিয়ারের নিজের কথা থাকলে কারণের নিচে দেখানো হয়।',
    'किसी जुड़े हुए कूरियर ने यह पार्सल क्यों नहीं लिया। कूरियर के अपने शब्द, अगर हों, कारण के नीचे दिखते हैं।',
  ],
  'ezPlacement.whyNotServed': [
    'The courier does not deliver to this address or PIN code.',
    'কুরিয়ার এই ঠিকানা বা পিন কোডে ডেলিভারি দেয় না।',
    'कूरियर इस पते या पिन कोड पर डिलीवरी नहीं करता।',
  ],
  'ezPlacement.whyRefused': [
    'The courier said no when the waybill was asked for. Read its message.',
    'ওয়েবিল চাওয়ার সময় কুরিয়ার না বলেছে। তার বার্তাটি পড়ুন।',
    'वेबिल माँगने पर कूरियर ने मना कर दिया। उसका संदेश पढ़ें।',
  ],
  'ezPlacement.whyUnreachable': [
    'The courier’s system did not answer.',
    'কুরিয়ারের সিস্টেম সাড়া দেয়নি।',
    'कूरियर के सिस्टम ने जवाब नहीं दिया।',
  ],
  'ezPlacement.whyByHand': [
    'A staff member took it off its courier so it can be placed again.',
    'একজন কর্মী এটিকে তার কুরিয়ার থেকে সরিয়েছেন যাতে আবার দেওয়া যায়।',
    'एक कर्मचारी ने इसे इसके कूरियर से हटाया ताकि इसे फिर से रखा जा सके।',
  ],
  'ezPlacement.afterNeedsPicking': [
    'The products are not picked yet. After you add the waybill, the parcel still has to be picked and packed.',
    'পণ্য এখনো পিক করা হয়নি। ওয়েবিল যোগ করার পরও পার্সেলটি পিক ও প্যাক করতে হবে।',
    'सामान अभी उठाया नहीं गया है। वेबिल जोड़ने के बाद भी पार्सल को पिक और पैक करना होगा।',
  ],
  'ezPlacement.afterReady': [
    'The parcel is already packed and waiting. After you add the waybill it can go out.',
    'পার্সেলটি আগেই প্যাক করা আছে। ওয়েবিল যোগ করার পর এটি বের হতে পারে।',
    'पार्सल पहले से पैक है। वेबिल जोड़ने के बाद यह निकल सकता है।',
  ],

  // ── Courier decisions (/courier-decisions) ────────────────────────────
  'ezCourier.day': ['{n} day', '{n} দিন', '{n} दिन'],
  'ezCourier.days': ['{n} days', '{n} দিন', '{n} दिन'],
  'ezCourier.hours': ['{n}h', '{n} ঘণ্টা', '{n} घंटे'],
  'ezCourier.cod': ['COD', 'সিওডি', 'सीओडी'],
  'ezCourier.waitingCount': ['{n} waiting', '{n}টি অপেক্ষায়', '{n} प्रतीक्षा में'],
  'ezCourier.pickInfo': [
    'Press a carrier to book the parcel with it.\n\nIt is booked straight away. There is no second step, so check the row first.\n\nThe price is on the right. The delivery days are under the name. The cheapest and the fastest are marked.',
    'পার্সেলটি বুক করতে একটি ক্যারিয়ারে চাপ দিন।\n\nসঙ্গে সঙ্গে বুক হয়ে যায়। দ্বিতীয় কোনো ধাপ নেই, তাই আগে সারিটি দেখে নিন।\n\nদাম ডান পাশে। ডেলিভারির দিন নামের নিচে। সবচেয়ে সস্তা ও সবচেয়ে দ্রুতটি চিহ্নিত আছে।',
    'पार्सल बुक करने के लिए किसी कैरियर को दबाएँ।\n\nयह तुरंत बुक हो जाता है। कोई दूसरा चरण नहीं है, इसलिए पहले पंक्ति देख लें।\n\nकीमत दाईं ओर है। डिलीवरी के दिन नाम के नीचे हैं। सबसे सस्ता और सबसे तेज़ चिह्नित हैं।',
  ],

  // ── Re-attempt requests (/reattempt-requests) ─────────────────────────
  'ezReattempt.reasonLabel': [
    'Why the client is asking',
    'ক্লায়েন্ট কেন চাইছেন',
    'क्लाइंट क्यों कह रहे हैं',
  ],
  'ezReattempt.approveInfo': [
    'The order goes back into the call queue and an agent phones the customer again.\n\nYou choose how many extra calls to allow.\n\nThe customer already said no once, so read the client’s reason first.',
    'অর্ডারটি আবার কল কিউতে যায় এবং একজন এজেন্ট গ্রাহককে আবার ফোন করেন।\n\nকতগুলো অতিরিক্ত কল দেওয়া হবে তা আপনি ঠিক করেন।\n\nগ্রাহক একবার না বলেছেন, তাই আগে ক্লায়েন্টের কারণটি পড়ুন।',
    'ऑर्डर फिर से कॉल कतार में जाता है और एक एजेंट ग्राहक को दोबारा फ़ोन करता है।\n\nकितनी अतिरिक्त कॉल दी जाएँ, यह आप चुनते हैं।\n\nग्राहक एक बार मना कर चुका है, इसलिए पहले क्लाइंट का कारण पढ़ें।',
  ],

  // ── Pick by name instead of typing an id (stock forms) ────────────────
  'ezPick.client': ['Client', 'ক্লায়েন্ট', 'क्लाइंट'],
  'ezPick.product': ['Product', 'পণ্য', 'उत्पाद'],
  'ezPick.bin': ['Shelf (bin)', 'তাক (বিন)', 'शेल्फ़ (बिन)'],
  'ezPick.warehouse': ['Warehouse', 'গুদাম', 'गोदाम'],
  'ezPick.warehouseHint': [
    'Only used to list its shelves.',
    'শুধু এর তাকগুলো দেখাতে লাগে।',
    'केवल इसकी शेल्फ़ दिखाने के लिए।',
  ],
  'ezPick.choose': ['Choose…', 'বেছে নিন…', 'चुनें…'],
  'ezPick.typed': ['Typed by hand', 'হাতে লেখা', 'हाथ से लिखा गया'],
  'ezPick.byHand': ['Type the id instead', 'এর বদলে আইডি লিখুন', 'इसके बजाय आईडी लिखें'],
  'ezPick.warehouseFirst': [
    'Choose the warehouse first.',
    'আগে গুদাম বেছে নিন।',
    'पहले गोदाम चुनें।',
  ],
  'ezPick.findProduct': ['Find the product', 'পণ্য খুঁজুন', 'उत्पाद खोजें'],
  'ezPick.findHint': [
    'Type a name, SKU or barcode.',
    'নাম, SKU বা বারকোড লিখুন।',
    'नाम, SKU या बारकोड लिखें।',
  ],
  'ezPick.searching': ['Searching…', 'খোঁজা হচ্ছে…', 'खोज रहे हैं…'],
  'ezPick.noMatch': ['Nothing matches.', 'কিছু মেলেনি।', 'कुछ नहीं मिला।'],
  'ezPick.change': ['Change', 'বদলান', 'बदलें'],
  'ezPick.batch': ['Batch', 'ব্যাচ', 'बैच'],
  'ezPick.order': ['Order', 'অর্ডার', 'ऑर्डर'],
  'ezPick.findOrder': ['Find the order', 'অর্ডার খুঁজুন', 'ऑर्डर खोजें'],
  'ezPick.findOrderHint': [
    'Type an order number, waybill or phone.',
    'অর্ডার নম্বর, ওয়েবিল বা ফোন লিখুন।',
    'ऑर्डर नंबर, वेबिल या फ़ोन लिखें।',
  ],
  'ezPick.remittance': [
    'Payout that paid this',
    'যে পেআউটে এটি দেওয়া হয়েছে',
    'जिस पेआउट से यह चुकाया गया',
  ],
  'ezPick.staff': ['Staff member', 'স্টাফ সদস্য', 'स्टाफ़ सदस्य'],
  'ezPick.store': ['Member store', 'মেম্বার স্টোর', 'मेंबर स्टोर'],
  'ezPick.shelfFirst': ['Choose the shelf first.', 'আগে তাক বেছে নিন।', 'पहले शेल्फ़ चुनें।'],
  'ezPick.noBatchHere': [
    'Nothing of this product is on that shelf. Type the batch id below.',
    'ওই তাকে এই পণ্যের কিছু নেই। নিচে ব্যাচ আইডি লিখুন।',
    'उस शेल्फ़ पर इस उत्पाद का कुछ नहीं है। नीचे बैच आईडी लिखें।',
  ],
  'ezPick.onShelf': ['{n} on the shelf', 'তাকে {n}টি', 'शेल्फ़ पर {n}'],

  // ── One client's page ─────────────────────────────────────────────────
  'reweigh.title': ['Charged for extra weight', 'বাড়তি ওজনের চার্জ', 'ज़्यादा वज़न का शुल्क'],
  'reweigh.info': [
    'Delhivery weighs parcels again at the end and charges more if they are heavier. These are our parcels where that happened. Booked weight is what we sent when booking, added up from product weights; it was not measured on a scale.',
    'Delhivery শেষে আবার পার্সেল ওজন করে, ভারী হলে বেশি কাটে। যেগুলোতে তা হয়েছে সেগুলো এখানে। বুকিং ওজন পণ্যের ওজন যোগ করে পাঠানো, দাঁড়িপাল্লায় মাপা নয়।',
    'Delhivery आखिर में पार्सल दोबारा तौलता है और भारी होने पर ज़्यादा काटता है। ये हमारे वही पार्सल हैं। बुकिंग वज़न उत्पादों के वज़न जोड़कर भेजा गया है, तराज़ू पर तौला नहीं गया।',
  ],
  'reweigh.show': ['Show', 'দেখান', 'दिखाएँ'],
  'reweigh.kind.RETURN': ['Returns', 'রিটার্ন', 'रिटर्न'],
  'reweigh.kind.DELIVERY': ['Delivered', 'ডেলিভারি হয়েছে', 'डिलीवर हुए'],
  'reweigh.kind.ALL': ['All', 'সব', 'सभी'],
  'reweigh.count': ['{n} parcels', '{n}টি পার্সেল', '{n} पार्सल'],
  'reweigh.download': ['Download list', 'তালিকা ডাউনলোড', 'सूची डाउनलोड करें'],
  'reweigh.order': ['Order', 'অর্ডার', 'ऑर्डर'],
  'reweigh.booked': ['Booked weight', 'বুকিং ওজন', 'बुकिंग वज़न'],
  'reweigh.charged': ['Charged weight', 'চার্জের ওজন', 'शुल्क वाला वज़न'],
  'reweigh.before': ['Charge before', 'আগের চার্জ', 'पहले का शुल्क'],
  'reweigh.after': ['Charge after', 'পরের চার্জ', 'बाद का शुल्क'],
  'reweigh.extra': ['Extra', 'বাড়তি', 'अतिरिक्त'],
  'reweigh.date': ['Date', 'তারিখ', 'तारीख'],
  'reweigh.grams': ['{n} g', '{n} গ্রাম', '{n} ग्राम'],
  'reweigh.none': [
    'No parcel was charged for extra weight.',
    'কোনো পার্সেলে বাড়তি ওজনের চার্জ হয়নি।',
    'किसी पार्सल पर ज़्यादा वज़न का शुल्क नहीं लगा।',
  ],
  'reweigh.more': ['Show more ({n} left)', 'আরও দেখুন ({n}টি বাকি)', 'और दिखाएँ ({n} बाकी)'],
  'reweigh.unpriced': [
    'Returns with no return cost: {n}',
    'রিটার্ন খরচ নেই এমন রিটার্ন: {n}',
    'बिना रिटर्न खर्च वाले रिटर्न: {n}',
  ],
  'reweigh.unpricedInfo': [
    'We received these back, but the courier wallet shows no return charge for them. Each line lists every charge and refund we hold.',
    'এগুলো আমরা ফেরত পেয়েছি, কিন্তু কুরিয়ার ওয়ালেটে রিটার্ন চার্জ নেই। প্রতিটিতে আমাদের কাছে থাকা সব চার্জ ও ফেরত দেখানো হয়েছে।',
    'ये हमें वापस मिल गए, पर कूरियर वॉलेट में इनका रिटर्न शुल्क नहीं है। हर एक में हमारे पास मौजूद सारे शुल्क और रिफंड दिखाए गए हैं।',
  ],
  'reweigh.courier': ['Courier', 'কুরিয়ার', 'कूरियर'],
  'reweigh.received': ['Received back', 'ফেরত পাওয়া', 'वापस मिला'],
  'reweigh.charges': ['Charges we hold', 'আমাদের কাছে থাকা চার্জ', 'हमारे पास मौजूद शुल्क'],
  'reweigh.noCharges': ['No charge at all', 'কোনো চার্জ নেই', 'कोई शुल्क नहीं'],
  'reweigh.taken': ['Taken', 'কাটা', 'काटा'],
  'reweigh.refunded': ['Refunded', 'ফেরত', 'वापस किया'],
  'ezClient.jump': ['Jump to a section', 'একটি অংশে যান', 'किसी हिस्से पर जाएँ'],
  'ezClient.settings': ['Settings', 'সেটিংস', 'सेटिंग्स'],
  'ezClient.couriers': ['Couriers', 'কুরিয়ার', 'कूरियर'],
  'ezClient.memberStores': ['Member stores', 'মেম্বার স্টোর', 'मेंबर स्टोर'],
  'ezClient.onFile': ['Bank account on file', 'নথিভুক্ত ব্যাংক অ্যাকাউন্ট', 'दर्ज बैंक खाता'],
  'ezClient.bank': ['Bank', 'ব্যাংক', 'बैंक'],
  'ezClient.branch': ['Branch', 'শাখা', 'शाखा'],
  'ezClient.accountName': ['Account name', 'অ্যাকাউন্টের নাম', 'खाते का नाम'],
  'ezClient.accountNumber': ['Account number', 'অ্যাকাউন্ট নম্বর', 'खाता संख्या'],
  'ezClient.routing': ['Routing number', 'রাউটিং নম্বর', 'राउटिंग नंबर'],
  'ezClient.swift': ['SWIFT code', 'SWIFT কোড', 'SWIFT कोड'],
  'ezClient.noBank': [
    'No bank account on file yet.',
    'এখনও কোনো ব্যাংক অ্যাকাউন্ট নথিভুক্ত নেই।',
    'अभी कोई बैंक खाता दर्ज नहीं है।',
  ],
  'ezClient.call': ['Call {phone}', '{phone} নম্বরে কল করুন', '{phone} पर कॉल करें'],
  'ezClient.changed': [
    'Changed for this client',
    'এই ক্লায়েন্টের জন্য বদলানো',
    'इस क्लाइंट के लिए बदली गई',
  ],
  'ezClient.all': ['All settings', 'সব সেটিংস', 'सभी सेटिंग्स'],
  'ezClient.find': ['Find a setting', 'সেটিং খুঁজুন', 'सेटिंग खोजें'],
  'ezClient.noMatch': ['No setting matches.', 'কোনো সেটিং মেলেনি।', 'कोई सेटिंग नहीं मिली।'],
  'ezClient.nothingChanged': [
    'Nothing is changed for this client. Everything follows the system default.',
    'এই ক্লায়েন্টের জন্য কিছুই বদলানো হয়নি। সবকিছু সিস্টেম ডিফল্ট অনুযায়ী চলছে।',
    'इस क्लाइंट के लिए कुछ नहीं बदला गया है। सब कुछ सिस्टम डिफ़ॉल्ट पर है।',
  ],
  'ezCourier.credentialsSafe': [
    'Credentials are stored encrypted',
    'পরিচয়তথ্য এনক্রিপ্ট করে রাখা হয়',
    'क्रेडेंशियल एन्क्रिप्ट करके रखे जाते हैं',
  ],
  'easy.whatThisDoes': ['What this does', 'এটি কী করে', 'यह क्या करता है'],
  'easy.showAll': ['Show all {n}', 'সব {n}টি দেখান', 'सभी {n} दिखाएँ'],
  'easy.showFewer': ['Show fewer', 'কম দেখান', 'कम दिखाएँ'],
});
