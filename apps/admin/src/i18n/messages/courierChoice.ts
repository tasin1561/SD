import { defineMessages } from '../define';

/** Letting a client choose the courier, and what that did to a parcel. */
export const courierChoice = defineMessages({
  'courierChoice.title': [
    'Client chooses the courier',
    'ক্লায়েন্ট কুরিয়ার বেছে নেয়',
    'क्लाइंट कूरियर चुनता है',
  ],
  'courierChoice.switch': [
    'Let this client choose the courier',
    'এই ক্লায়েন্টকে কুরিয়ার বাছতে দিন',
    'इस क्लाइंट को कूरियर चुनने दें',
  ],
  'courierChoice.on': ['ON', 'চালু', 'चालू'],
  'courierChoice.off': ['OFF', 'বন্ধ', 'बंद'],
  'courierChoice.onDesc': [
    'They see Delhivery, Shiprocket, Other and Default on the order form, the edit form, the bulk upload file and the rows waiting to be fixed.',
    'অর্ডার ফর্ম, এডিট ফর্ম, বাল্ক আপলোড ফাইল ও ঠিক করার অপেক্ষায় থাকা সারিতে তারা Delhivery, Shiprocket, Other ও Default দেখে।',
    'ऑर्डर फ़ॉर्म, एडिट फ़ॉर्म, बल्क अपलोड फ़ाइल और ठीक होने वाली पंक्तियों में उन्हें Delhivery, Shiprocket, Other और Default दिखता है।',
  ],
  'courierChoice.offDesc': [
    'They do not see the option anywhere. Skydrop chooses the courier.',
    'তারা কোথাও এই অপশন দেখে না। কুরিয়ার Skydrop বেছে নেয়।',
    'उन्हें यह विकल्प कहीं नहीं दिखता। कूरियर Skydrop चुनता है।',
  ],
  'courierChoice.rule': [
    'If the courier they chose does not take a parcel, it goes to manual placement. No other courier is tried.',
    'তাদের বাছা কুরিয়ার পার্সেল না নিলে সেটি ম্যানুয়াল প্লেসমেন্টে যায়। অন্য কোনো কুরিয়ারে চেষ্টা হয় না।',
    'उनका चुना कूरियर पार्सल न ले तो वह मैनुअल प्लेसमेंट में जाता है। किसी और कूरियर से कोशिश नहीं होती।',
  ],
  'courierChoice.askedFor': ['Client asked for', 'ক্লায়েন্ট চেয়েছে', 'क्लाइंट ने माँगा'],
  'courierChoice.other': ['Other', 'অন্য', 'अन्य'],
  'courierChoice.whyOther': [
    'The client chose Other',
    'ক্লায়েন্ট অন্য বেছেছে',
    'क्लाइंट ने अन्य चुना',
  ],
  'courierChoice.whyOtherDetail': [
    'They want it placed by hand, so no courier was asked.',
    'তারা হাতে দিতে চায়, তাই কোনো কুরিয়ারকে বলা হয়নি।',
    'वे इसे हाथ से भिजवाना चाहते हैं, इसलिए किसी कूरियर से नहीं पूछा गया।',
  ],
  'courierChoice.whyRefused': [
    'The client chose {courier}, and it did not take the parcel',
    'ক্লায়েন্ট {courier} বেছেছে, কিন্তু সে পার্সেলটি নেয়নি',
    'क्लाइंट ने {courier} चुना, पर उसने पार्सल नहीं लिया',
  ],
  'courierChoice.noOther': [
    'No other courier was tried, because the client chose this one.',
    'ক্লায়েন্ট এটি বেছেছে বলে অন্য কোনো কুরিয়ারে চেষ্টা হয়নি।',
    'क्लाइंट ने यही चुना था, इसलिए किसी और कूरियर से कोशिश नहीं हुई।',
  ],
  'courierChoice.said': ['{courier} said', '{courier} বলেছে', '{courier} ने कहा'],
  'courierChoice.noWords': ['It gave no reason.', 'কোনো কারণ জানায়নি।', 'कोई कारण नहीं बताया।'],
});
