import { defineMessages } from '../define';

/** Copy owned by the admin "Order uploads" page. */
export const orderUploads = defineMessages({
  'orderUploads.title': ['Order uploads', 'অর্ডার আপলোড'],
  'orderUploads.pageTitle': ['Order uploads · Skydrop Admin', 'অর্ডার আপলোড · Skydrop Admin'],
  'orderUploads.about': [
    'Every order CSV a client uploaded, newest first: who uploaded it, how many rows became orders, how many failed and how many still wait in the client\'s waiting list. "File" downloads the original exactly as uploaded; "Errors" downloads the failed-rows report the client was given.',
    'ক্লায়েন্টের আপলোড করা প্রতিটি অর্ডার CSV, নতুনটি আগে: কে আপলোড করেছে, কয়টি সারি অর্ডার হয়েছে, কয়টি ব্যর্থ হয়েছে আর কয়টি ক্লায়েন্টের অপেক্ষমাণ তালিকায় আছে। "ফাইল" আপলোড করা মূল ফাইলটি হুবহু ডাউনলোড করে; "ত্রুটি" ক্লায়েন্টকে দেওয়া ব্যর্থ সারির রিপোর্ট ডাউনলোড করে।',
  ],
  'orderUploads.client': ['Client', 'ক্লায়েন্ট'],
  'orderUploads.allClients': ['All clients', 'সব ক্লায়েন্ট'],
  'orderUploads.uploaded': ['Uploaded', 'আপলোড'],
  'orderUploads.file': ['File', 'ফাইল'],
  'orderUploads.by': ['By', 'যিনি'],
  'orderUploads.byClient': ['Client', 'ক্লায়েন্ট'],
  'orderUploads.byStaff': ['Staff', 'স্টাফ'],
  'orderUploads.byStore': ['Member store', 'মেম্বার স্টোর'],
  'orderUploads.rows': ['Rows', 'সারি'],
  'orderUploads.orders': ['Orders', 'অর্ডার'],
  'orderUploads.failed': ['Failed', 'ব্যর্থ'],
  'orderUploads.waiting': ['Waiting', 'অপেক্ষমাণ'],
  'orderUploads.status': ['Status', 'অবস্থা'],
  'orderUploads.download': ['Download', 'ডাউনলোড'],
  'orderUploads.downloadFile': ['File', 'ফাইল'],
  'orderUploads.downloadErrors': ['Errors', 'ত্রুটি'],
  'orderUploads.none': ['No uploads yet.', 'এখনো কোনো আপলোড নেই।'],
  'orderUploads.couldNotDownload': ['Could not download the file.', 'ফাইলটি ডাউনলোড করা যায়নি।'],
  'orderUploads.previous': ['Previous', 'আগের'],
  'orderUploads.next': ['Next', 'পরের'],
  'orderUploads.pageOf': ['Page {page} of {pages}', 'পৃষ্ঠা {page} / {pages}'],
});
