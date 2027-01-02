import { defineMessages } from '../define';

/** Choosing the courier for an order. Shown only to clients Skydrop has turned it on for. */
export const courierChoice = defineMessages({
  'courierChoice.label': ['Send with', 'যে কুরিয়ারে পাঠাবেন'],
  'courierChoice.optDefault': ['Default (Skydrop chooses)', 'ডিফল্ট (Skydrop বেছে নেবে)'],
  'courierChoice.optOther': ['Other (our team arranges it)', 'অন্য (আমাদের টিম ব্যবস্থা করবে)'],
  'courierChoice.hintDefault': [
    'We pick the courier for this order.',
    'এই অর্ডারের কুরিয়ার আমরা বেছে নেব।',
  ],
  'courierChoice.hintNamed': [
    'If {courier} does not take this parcel, our team places it with another courier by hand.',
    '{courier} পার্সেলটি না নিলে আমাদের টিম হাতে অন্য কুরিয়ারে দেবে।',
  ],
  'courierChoice.hintOther': [
    'Our team places this parcel with a courier by hand.',
    'আমাদের টিম এই পার্সেলটি হাতে কোনো কুরিয়ারে দেবে।',
  ],
  'courierChoice.asked': ['You chose to send with', 'আপনি যে কুরিয়ার বেছেছেন'],
  'courierChoice.other': ['Other', 'অন্য'],
  'courierChoice.field': ['Courier', 'কুরিয়ার'],
  'courierChoice.setField': [
    'Courier (Delhivery, Shiprocket, Other or Default)',
    'কুরিয়ার (Delhivery, Shiprocket, Other অথবা Default)',
  ],
  'courierChoice.blank': ['Not set (Default)', 'দেওয়া নেই (ডিফল্ট)'],
  'courierChoice.notKnown': [
    '{value} (not a courier we know)',
    '{value} (আমাদের চেনা কুরিয়ার নয়)',
  ],
});
