import { defineMessages } from '../define';

/** Copy owned by the "Sales by SKU" report. */
export const salesBySku = defineMessages({
  'salesBySku.title': ['Sales by SKU', 'SKU অনুযায়ী বিক্রি'],
  'salesBySku.about': [
    'Every parcel booked with a courier in these dates, one row per product, with your SKU exactly as you keep it. Use it for GST instead of the courier files: one clean list for every courier. Dates are Indian dates. Download CSV gives exactly the rows shown under the filter.',
    'এই তারিখগুলোতে কুরিয়ারে বুক হওয়া প্রতিটি পার্সেল, প্রতি পণ্যে এক সারি, আপনার রাখা SKU হুবহু। GST-এর জন্য কুরিয়ারের ফাইলের বদলে এটি ব্যবহার করুন: সব কুরিয়ারের এক পরিষ্কার তালিকা। তারিখগুলো ভারতীয় সময়ের। CSV ডাউনলোডে ফিল্টারে দেখানো সারিগুলোই আসে।',
  ],
  'salesBySku.orders': ['Orders', 'অর্ডার'],
  'salesBySku.dates': ['Booked between', 'বুকিংয়ের সময়'],
  'salesBySku.from': ['From', 'থেকে'],
  'salesBySku.to': ['To', 'পর্যন্ত'],
  'salesBySku.courier': ['Courier', 'কুরিয়ার'],
  'salesBySku.allCouriers': ['All couriers', 'সব কুরিয়ার'],
  'salesBySku.downloadCsv': ['Download CSV', 'CSV ডাউনলোড'],
  'salesBySku.lines': ['Lines', 'সারি'],
  'salesBySku.units': ['Units', 'পিস'],
  'salesBySku.amount': ['Amount', 'পরিমাণ'],
  'salesBySku.parcels': ['Parcels', 'পার্সেল'],
  'salesBySku.colDate': ['Booked', 'বুকিং'],
  'salesBySku.colOrder': ['Order', 'অর্ডার'],
  'salesBySku.colAwb': ['AWB', 'AWB'],
  'salesBySku.colSku': ['SKU', 'SKU'],
  'salesBySku.colProduct': ['Product', 'পণ্য'],
  'salesBySku.colQty': ['Qty', 'সংখ্যা'],
  'salesBySku.colAmount': ['Amount', 'পরিমাণ'],
  'salesBySku.colStatus': ['Status', 'অবস্থা'],
  'salesBySku.statusBooked': ['Booked', 'বুক হয়েছে'],
  'salesBySku.statusOnTheWay': ['On the way', 'পথে'],
  'salesBySku.statusDelivered': ['Delivered', 'ডেলিভারি হয়েছে'],
  'salesBySku.statusReturned': ['Returned', 'ফেরত'],
  'salesBySku.statusLost': ['Lost or damaged', 'হারানো বা ক্ষতিগ্রস্ত'],
  'salesBySku.none': [
    'No parcels booked in these dates.',
    'এই তারিখগুলোতে কোনো পার্সেল বুক হয়নি।',
  ],
  'salesBySku.showingFirst': [
    'Showing the first {shown} of {total} rows here. Download CSV has them all.',
    'এখানে {total}টির মধ্যে প্রথম {shown}টি সারি দেখানো হচ্ছে। CSV ডাউনলোডে সবগুলো আছে।',
  ],
  'salesBySku.truncated': [
    'Too many rows for one file: pick fewer days to get them all.',
    'এক ফাইলে অনেক বেশি সারি: সবগুলো পেতে কম দিন বেছে নিন।',
  ],
});
