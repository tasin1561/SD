import { defineMessages } from '../define';

/** Copy owned by the "orderImport" feature. */
export const orderImport = defineMessages({
  'orderImport.uploadFailed': ['Upload failed', 'আপলোড ব্যর্থ হয়েছে'],
  'orderImport.pickACsvFile': ['Pick a CSV file first.', 'আগে একটি CSV ফাইল বেছে নিন।'],
  'orderImport.fileMustBeA': ['File must be a .csv', 'ফাইল অবশ্যই .csv হতে হবে'],
  'orderImport.importQueuedRefreshTo': [
    'Import queued — refresh to track progress.',
    'ইম্পোর্ট কিউতে আছে — অগ্রগতি দেখতে রিফ্রেশ করুন।',
  ],
  'orderImport.upload': ['Upload', 'আপলোড'],
  'orderImport.oneRowIsOne': [
    'One row is one product line. Rows sharing a reference are one order.',
    'একটি সারি মানে একটি পণ্যের লাইন। একই রেফারেন্সের সারিগুলো মিলে একটি অর্ডার।',
  ],
  'orderImport.oneRowIsOne2': [
    'One row is one product or variant.',
    'একটি সারি মানে একটি পণ্য বা ভ্যারিয়েন্ট।',
  ],
  'orderImport.downloadTemplate': ['Download template', 'টেমপ্লেট ডাউনলোড'],
  'orderImport.downloading': ['Downloading…', 'ডাউনলোড হচ্ছে…'],
  'orderImport.downloaded': ['Downloaded', 'ডাউনলোড হয়েছে'],
  'orderImport.downloadTheTemplateFill': [
    'Download the template, fill it in, then upload here. Nothing is imported until you have seen what we matched.',
    'টেমপ্লেট ডাউনলোড করে পূরণ করুন, তারপর এখানে আপলোড করুন। আমরা কী মিলিয়েছি তা না দেখা পর্যন্ত কিছুই ইম্পোর্ট হয় না।',
  ],
  'orderImport.dropYourCsvHere': ['Drop your CSV here', 'আপনার CSV এখানে ছাড়ুন'],
  'orderImport.chooseCsv': ['Choose CSV…', 'CSV বেছে নিন…'],
  'orderImport.uploadAndCheck': ['Upload and check', 'আপলোড ও যাচাই'],
  'orderImport.checking': ['Checking…', 'যাচাই হচ্ছে…'],
  'orderImport.checkBeforeImporting': ['Check before importing', 'ইম্পোর্টের আগে যাচাই করুন'],
  'orderImport.order': [' · {orderCount} order{plural}', ' · {orderCount}টি অর্ডার'],
  'orderImport.nothingHasBeenImported': [
    'Nothing has been imported yet. Check what we matched, then import.',
    'এখনো কিছু ইম্পোর্ট হয়নি। আমরা কী মিলিয়েছি দেখে নিন, তারপর ইম্পোর্ট করুন।',
  ],
  'orderImport.missingColumns': ['Missing columns', 'অনুপস্থিত কলাম'],
  'orderImport.addThemToYour': [
    '{missingRequired}. Add them to your file and upload again — every row would fail without them.',
    '{missingRequired}। এগুলো আপনার ফাইলে যোগ করে আবার আপলোড করুন — এগুলো ছাড়া প্রতিটি সারি ব্যর্থ হবে।',
  ],
  'orderImport.tooManyRowsThe': [
    'Too many rows — the limit is {rowLimit}. Split the file.',
    'সারি অনেক বেশি — সীমা {rowLimit}। ফাইলটি ভাগ করুন।',
  ],
  'orderImport.rowWillNotImport': [
    '{rowsWithProblems} row{plural} will not import',
    '{rowsWithProblems}টি সারি ইম্পোর্ট হবে না',
  ],
  'orderImport.andMore': [' · and {problems} more', ' · এবং আরও {problems}টি'],
  'orderImport.theRestWillImport': [
    '. The rest will import; you can fix these afterwards from the import’s own page.',
    '। বাকিগুলো ইম্পোর্ট হবে; এগুলো পরে ইম্পোর্টের নিজস্ব পেজ থেকে ঠিক করতে পারবেন।',
  ],
  'orderImport.columnsWeRecogniseAnd': [
    'Columns we recognise and do not need:',
    'যে কলামগুলো আমরা চিনি কিন্তু দরকার নেই:',
  ],
  'orderImport.columnsWeWillIgnore': ['Columns we will ignore:', 'যে কলামগুলো আমরা উপেক্ষা করব:'],
  'orderImport.whatWeMatched': ['What we matched', 'আমরা যা মিলিয়েছি'],
  'orderImport.queuing': ['Queuing…', 'কিউতে দেওয়া হচ্ছে…'],
  'orderImport.discard': ['Discard', 'বাতিল করুন'],
  'orderImport.recentImports': ['Recent imports', 'সাম্প্রতিক ইম্পোর্ট'],
  'orderImport.shownNewestFirst': [
    '{items} shown, newest first',
    '{items}টি দেখানো হচ্ছে, নতুন আগে',
  ],
  'orderImport.loadingRecentImports': ['Loading recent imports…', 'সাম্প্রতিক ইম্পোর্ট লোড হচ্ছে…'],
  'orderImport.failedToLoadUploads': ['Failed to load uploads.', 'আপলোড লোড করা যায়নি।'],
  'orderImport.noImportsYet': ['No imports yet', 'এখনো কোনো ইম্পোর্ট নেই'],
  'orderImport.uploadACsvAbove': [
    'Upload a CSV above to start your first import.',
    'প্রথম ইম্পোর্ট শুরু করতে উপরে একটি CSV আপলোড করুন।',
  ],
  'orderImport.file': ['File', 'ফাইল'],
  'orderImport.status': ['Status', 'স্ট্যাটাস'],
  'orderImport.rows': ['Rows', 'সারি'],
  'orderImport.created': ['Created', 'তৈরি হয়েছে'],
  'orderImport.failed': ['Failed', 'ব্যর্থ'],
  'orderImport.when': ['When', 'কখন'],
  'orderImport.errorReport': ['Error report', 'ত্রুটির রিপোর্ট'],
  'orderImport.downloadTemplateXlsx': ['Download Excel template', 'Excel টেমপ্লেট ডাউনলোড'],
  'orderImport.downloadTemplateCsv': ['CSV template', 'CSV টেমপ্লেট'],
  'orderImport.errorsXlsx': ['Errors (Excel)', 'ত্রুটি (Excel)'],
  'orderImport.fileMustBeCsvOrXlsx': [
    'File must be a .xlsx or .csv',
    'ফাইল অবশ্যই .xlsx বা .csv হতে হবে',
  ],
  'orderImport.dropYourSheetHere': [
    'Drop your Excel or CSV file here',
    'আপনার Excel বা CSV ফাইল এখানে ছাড়ুন',
  ],
  'orderImport.errorsCsv': ['Errors CSV', 'ত্রুটির CSV'],
  'orderImport.viewErrors': ['View errors', 'ত্রুটি দেখুন'],
  'orderImport.errorReportPreparing': ['Preparing error report…', 'ত্রুটির রিপোর্ট তৈরি হচ্ছে…'],
  'orderImport.importing': ['Importing {fileName}', '{fileName} ইম্পোর্ট হচ্ছে'],
  'orderImport.importFinished': ['Import finished', 'ইম্পোর্ট শেষ হয়েছে'],
  'orderImport.importStopped': ['Import stopped', 'ইম্পোর্ট থেমে গেছে'],
  'orderImport.queuedAWorkerWill': [
    'Queued. A worker will pick this up shortly; the counts below start moving when it does.',
    'কিউতে আছে। একটি ওয়ার্কার শিগগির এটি তুলে নেবে; তখন নিচের সংখ্যাগুলো বাড়তে শুরু করবে।',
  ],
  'orderImport.runningNowTheCounts': [
    'Running now — the counts below refresh every few seconds while you watch.',
    'এখন চলছে — আপনি দেখার সময় নিচের সংখ্যাগুলো কয়েক সেকেন্ড পরপর হালনাগাদ হয়।',
  ],
  'orderImport.finishedEveryRowIn': [
    'Finished. Every row in the file was accepted.',
    'শেষ হয়েছে। ফাইলের প্রতিটি সারি গ্রহণ করা হয়েছে।',
  ],
  'orderImport.finishedButSomeRows': [
    'Finished, but some rows were rejected. The error report lists each one with its reason — fix those rows and upload just them again.',
    'শেষ হয়েছে, কিন্তু কিছু সারি প্রত্যাখ্যাত হয়েছে। ত্রুটির রিপোর্টে প্রতিটির কারণ আছে — সেই সারিগুলো ঠিক করে শুধু সেগুলোই আবার আপলোড করুন।',
  ],
  'orderImport.theImportStoppedBefore': [
    'The import stopped before it could finish. Nothing more will be created from this file; correct it and upload again.',
    'ইম্পোর্ট শেষ হওয়ার আগেই থেমে গেছে। এই ফাইল থেকে আর কিছু তৈরি হবে না; ঠিক করে আবার আপলোড করুন।',
  ],
  'orderImport.cancelledAnyRowsAlready': [
    'Cancelled. Any rows already imported stayed imported — the rest were never read.',
    'বাতিল হয়েছে। যে সারিগুলো ইতিমধ্যে ইম্পোর্ট হয়েছে সেগুলো থাকছে — বাকিগুলো পড়াই হয়নি।',
  ],
  'orderImport.couldNotDownloadThe': [
    'Could not download the error report.',
    'ত্রুটির রিপোর্ট ডাউনলোড করা যায়নি।',
  ],
  'orderImport.bulkOrderImport': ['Bulk order import', 'বাল্ক অর্ডার ইম্পোর্ট'],
  'orderImport.loadingImport': ['Loading import…', 'ইম্পোর্ট লোড হচ্ছে…'],
  'orderImport.failedToLoadThis': ['Failed to load this import.', 'এই ইম্পোর্ট লোড করা যায়নি।'],
  'orderImport.thisImportCouldNot': [
    'This import could not be found.',
    'এই ইম্পোর্টটি পাওয়া যায়নি।',
  ],
  'orderImport.clientConsole': ['Client console', 'ক্লায়েন্ট কনসোল'],
  'orderImport.fulfilment': ['Fulfilment', 'ফুলফিলমেন্ট'],
  'orderImport.orders': ['Orders', 'অর্ডার'],
  'orderImport.csvImport': ['CSV import', 'CSV ইম্পোর্ট'],
  'orderImport.rowsInFile': ['Rows in file', 'ফাইলের সারি'],
  'orderImport.ordersCreated': ['Orders created', 'তৈরি হওয়া অর্ডার'],
  'orderImport.stillCounting': ['Still counting.', 'এখনো গোনা হচ্ছে।'],
  'orderImport.rowsRefused': ['Rows refused', 'প্রত্যাখ্যাত সারি'],
  'orderImport.listedInTheError': ['Listed in the error report.', 'ত্রুটির রিপোর্টে তালিকাভুক্ত।'],
  'orderImport.rowsSkipped': ['Rows skipped', 'বাদ পড়া সারি'],
  'orderImport.alreadySentUnderThe': [
    'Already sent under the same reference — not duplicated.',
    'একই রেফারেন্সে আগেই পাঠানো হয়েছে — ডুপ্লিকেট করা হয়নি।',
  ],
  'orderImport.thisRun': ['This run', 'এই রান'],
  'orderImport.whenItRanAnd': ['When it ran, and for how long.', 'কখন চলেছে এবং কতক্ষণ লেগেছে।'],
  'orderImport.uploaded': ['Uploaded', 'আপলোড হয়েছে'],
  'orderImport.started': ['Started', 'শুরু হয়েছে'],
  'orderImport.finished': ['Finished', 'শেষ হয়েছে'],
  'orderImport.runningFor': ['Running for', 'চলছে'],
  'orderImport.took': ['Took', 'সময় লেগেছে'],
  'orderImport.importId': ['Import ID', 'ইম্পোর্ট আইডি'],
  'orderImport.errorReportCsv': ['Error report CSV', 'ত্রুটির রিপোর্ট CSV'],
  'orderImport.viewOrders': ['View orders', 'অর্ডার দেখুন'],
  'orderImport.importAnotherFile': ['Import another file', 'আরেকটি ফাইল ইম্পোর্ট করুন'],
  'orderImport.importOrderOne': ['Import {count} order', '{count}টি অর্ডার ইম্পোর্ট করুন'],
  'orderImport.importOrderMany': ['Import {count} orders', '{count}টি অর্ডার ইম্পোর্ট করুন'],
  'orderImport.importRowOne': ['Import {count} row', '{count}টি সারি ইম্পোর্ট করুন'],
  'orderImport.importRowMany': ['Import {count} rows', '{count}টি সারি ইম্পোর্ট করুন'],
  'orderImport.importFromFile': ['{action} from {fileName}', '{fileName} থেকে {action}'],
  'orderImport.rowProblem': ['Row {rowNumber}: {reason}', 'সারি {rowNumber}: {reason}'],
  'orderImport.didYouMean': [
    '{header} (did you mean {suggestion}?)',
    '{header} (আপনি কি {suggestion} বোঝাতে চেয়েছেন?)',
  ],
  'orderImport.rowInFile': ['{count} row in the file', 'ফাইলে {count}টি সারি'],
  'orderImport.rowHandled': [
    '{handled} of {count} row handled',
    '{count}টির মধ্যে {handled}টি সারি সম্পন্ন',
  ],
  'orderImport.rowsHandled': [
    '{handled} of {count} rows handled',
    '{count}টির মধ্যে {handled}টি সারি সম্পন্ন',
  ],
  'orderImport.rowsInTheFile': ['{count} rows in the file', 'ফাইলে {count}টি সারি'],
  'orderImport.downloadFailed': ['Download failed', 'ডাউনলোড ব্যর্থ হয়েছে'],
  'orderImport.uploadACsvOf': [
    'Upload an Excel or CSV file of orders. One row is one product line — give two rows the same reference and they become one order with two items. Re-uploading a reference you have already sent updates that order rather than placing it twice.',
    'অর্ডারের একটি Excel বা CSV ফাইল আপলোড করুন। একটি সারি মানে একটি পণ্যের লাইন — দুটি সারিতে একই রেফারেন্স দিলে সেগুলো দুটি পণ্যসহ একটি অর্ডার হবে। আগে পাঠানো কোনো রেফারেন্স আবার আপলোড করলে অর্ডারটি দুইবার না হয়ে হালনাগাদ হয়।',
  ],
  'orderImport.templateDownloadFailed': [
    'Template download failed',
    'টেমপ্লেট ডাউনলোড ব্যর্থ হয়েছে',
  ],
  'orderImport.putToSpacesFailed': [
    'PUT to Spaces failed: {status}',
    'Spaces-এ PUT ব্যর্থ হয়েছে: {status}',
  ],
  'orderImport.errorReportDownloadFailed': [
    'Error report download failed: {status}',
    'ত্রুটির রিপোর্ট ডাউনলোড ব্যর্থ হয়েছে: {status}',
  ],
  'orderImport.crumbOrders': ['Orders', 'অর্ডার'],
  'orderImport.importTitle': ['Bulk import', 'বাল্ক ইম্পোর্ট'],
  'orderImport.importOneLiner': [
    'One row per product line. Same Order ID = one order. Re-uploading an ID updates it.',
    'প্রতি পণ্য লাইনে একটি সারি। একই Order ID মানে একটি অর্ডার। একই ID আবার আপলোড করলে অর্ডার হালনাগাদ হয়।',
  ],
  'orderImport.templateExcelShort': ['Excel template', 'Excel টেমপ্লেট'],
  'orderImport.stepsLabel': ['Import steps', 'ইম্পোর্টের ধাপ'],
  'orderImport.stepDownload': ['Download template', 'টেমপ্লেট ডাউনলোড'],
  'orderImport.stepUpload': ['Upload file', 'ফাইল আপলোড'],
  'orderImport.stepReview': ['Review matches', 'মিল যাচাই'],
  'orderImport.stepImport': ['Import', 'ইম্পোর্ট'],
  'orderImport.stepMobile': ['Step {n} of 4 · {label}', 'ধাপ {n}/4 · {label}'],
  'orderImport.dropHint': [
    'Excel (.xlsx) or CSV, one row per product line',
    'Excel (.xlsx) বা CSV, প্রতি পণ্য লাইনে একটি সারি',
  ],
  'orderImport.chooseFile': ['Choose file', 'ফাইল বেছে নিন'],
  'orderImport.changeFile': ['Change file', 'ফাইল বদলান'],
  'orderImport.selectedFile': ['Selected file', 'নির্বাচিত ফাইল'],
  'orderImport.removeFile': ['Remove {name}', '{name} সরান'],
  'orderImport.reviewFirst': [
    'Nothing imports until you review',
    'যাচাই না করা পর্যন্ত কিছুই ইম্পোর্ট হয় না',
  ],
  'orderImport.guideTitle': ['Which columns do I need?', 'কোন কোন কলাম লাগবে?'],
  'orderImport.groupEvery': ['Required on every row', 'প্রতিটি সারিতে আবশ্যক'],
  'orderImport.groupOnce': ['Required once per order', 'প্রতি অর্ডারে একবার আবশ্যক'],
  'orderImport.groupOptional': ['Optional', 'ঐচ্ছিক'],
  'orderImport.chipExample': ['Example: {sample}', 'উদাহরণ: {sample}'],
  'orderImport.chipImportant': ['Important', 'গুরুত্বপূর্ণ'],
  'orderImport.ignoredOne': ['{count} column we ignore', '{count}টি কলাম আমরা উপেক্ষা করি'],
  'orderImport.ignoredMany': ['{count} columns we ignore', '{count}টি কলাম আমরা উপেক্ষা করি'],
  'orderImport.fullGuide': ['Full column guide', 'সম্পূর্ণ কলাম গাইড'],
  'orderImport.recentCount': ['Recent imports · {count}', 'সাম্প্রতিক ইম্পোর্ট · {count}'],
  'orderImport.noneYet': ['None yet', 'এখনও নেই'],
  'orderImport.uploadsAppearHere': [
    'Your uploads will appear here',
    'আপনার আপলোডগুলো এখানে দেখা যাবে',
  ],
  'orderImport.breadcrumbLabel': ['Breadcrumb', 'ব্রেডক্রাম্ব'],
  'orderImport.pickAFile': ['Pick a file first.', 'আগে একটি ফাইল বেছে নিন।'],
  'orderImport.reviewOrderOne': ['1 order', '1টি অর্ডার'],
  'orderImport.reviewOrderMany': ['{count} orders', '{count}টি অর্ডার'],
  'orderImport.reviewRowOne': ['1 row', '1টি সারি'],
  'orderImport.reviewRowMany': ['{count} rows', '{count}টি সারি'],
  'orderImport.reviewRowsOne': ['1 row', '1টি সারি'],
  'orderImport.reviewRowsMany': ['{count} rows', '{count}টি সারি'],
  'orderImport.reviewVerdictClean': [
    '{created} will be created. No rows were rejected.',
    '{created} তৈরি হবে। কোনো সারি বাতিল হয়নি।',
  ],
  'orderImport.reviewVerdictMixed': [
    '{created} will be created, {rejected} rejected.',
    '{created} তৈরি হবে, {rejected} বাতিল।',
  ],
  'orderImport.reviewVerdictNone': [
    'Nothing can be created: {rejected} rejected.',
    'কিছুই তৈরি করা যাবে না: {rejected} বাতিল।',
  ],
  'orderImport.reviewVerdictBlocked': [
    'This file cannot be imported yet.',
    'এই ফাইলটি এখনও ইম্পোর্ট করা যাবে না।',
  ],
  // "being created", not "created". `/process` QUEUES the job — these
  // counts come from the check, not from a finished import, and a queued
  // job can still fail. Claiming a result we do not have yet is the kind
  // of small untruth that makes a seller stop believing the whole screen
  // the first time the number does not match Recent imports.
  'orderImport.reviewDoneClean': [
    '{created} being created. No rows were rejected.',
    '{created} তৈরি হচ্ছে। কোনো সারি বাতিল হয়নি।',
  ],
  'orderImport.reviewDoneMixed': [
    '{created} being created, {rejected} rejected.',
    '{created} তৈরি হচ্ছে, {rejected} বাতিল।',
  ],
  'orderImport.autoQueuedNote': [
    'Imported automatically — the check found nothing to decide. Final results are in Recent imports.',
    'স্বয়ংক্রিয়ভাবে ইম্পোর্ট হয়েছে — যাচাইয়ে সিদ্ধান্ত নেওয়ার মতো কিছু পাওয়া যায়নি। চূড়ান্ত ফলাফল সাম্প্রতিক ইম্পোর্টে দেখুন।',
  ],
  'orderImport.autoStopMissing': [
    'Not imported automatically: a required column was not found.',
    'স্বয়ংক্রিয়ভাবে ইম্পোর্ট হয়নি: একটি আবশ্যক কলাম পাওয়া যায়নি।',
  ],
  'orderImport.autoStopBlocked': [
    'Not imported automatically: the file has a problem that must be fixed first.',
    'স্বয়ংক্রিয়ভাবে ইম্পোর্ট হয়নি: ফাইলে এমন সমস্যা আছে যা আগে ঠিক করতে হবে।',
  ],
  'orderImport.autoStopNone': [
    'Not imported automatically: no order in this file can be created.',
    'স্বয়ংক্রিয়ভাবে ইম্পোর্ট হয়নি: এই ফাইলের কোনো অর্ডার তৈরি করা যাবে না।',
  ],
  'orderImport.reviewRejectedHeading': ['Rejected rows', 'বাতিল হওয়া সারি'],
  'orderImport.reviewRowNo': ['Row {rowNumber}', 'সারি {rowNumber}'],
  'orderImport.reviewMoreRejected': [
    '{count} more rejected rows are not listed here.',
    'আরও {count}টি বাতিল সারি এখানে তালিকাভুক্ত নয়।',
  ],
  'orderImport.reviewRestImport': [
    'Every other row will import. You can fix the rejected ones afterwards from the import’s own page.',
    'বাকি সব সারি ইম্পোর্ট হবে। বাতিল সারিগুলো পরে ইম্পোর্টের নিজস্ব পেজ থেকে ঠিক করতে পারবেন।',
  ],
  // ── stock: what this file asks for against what you hold ────────────
  // The SENTENCES come from the server and are shown verbatim (FE-2) —
  // only the chrome around them is translated here. A client-side copy of
  // the rule, or of its wording, is exactly what FE-2 forbids.
  'orderImport.stockRefusalTitle': [
    'This file orders more than you have in stock',
    'এই ফাইলে আপনার স্টকের চেয়ে বেশি অর্ডার আছে',
  ],
  'orderImport.stockWarningTitle': [
    'More units than you have available',
    'আপনার কাছে যা আছে তার চেয়ে বেশি ইউনিট',
  ],
  'orderImport.stockShortfallRow': [
    '{requested} ordered, {available} available',
    '{requested} অর্ডার করা, {available} আছে',
  ],
  'orderImport.autoStopOversell': [
    'Not imported automatically: this file orders more than you have in stock, and your account holds stock when an order is placed.',
    'স্বয়ংক্রিয়ভাবে ইম্পোর্ট হয়নি: এই ফাইলে আপনার স্টকের চেয়ে বেশি অর্ডার আছে, আর আপনার অ্যাকাউন্টে অর্ডার করার সময়েই স্টক আটকে রাখা হয়।',
  ],
  'orderImport.switchAndImportOne': [
    'Switch and import {count} order',
    '{count}টি অর্ডার সুইচ করে ইম্পোর্ট করুন',
  ],
  'orderImport.switchAndImportMany': [
    'Switch and import {count} orders',
    '{count}টি অর্ডার সুইচ করে ইম্পোর্ট করুন',
  ],
  'orderImport.multiTitle': ['Several products in one order', 'এক অর্ডারে একাধিক পণ্য'],
  'orderImport.multiLead': [
    'Quantity is counted for EVERY product in the SKU cell. Use any one of these three ways:',
    'Quantity ধরা হয় SKU ঘরের প্রতিটি পণ্যের জন্য আলাদাভাবে। এই তিনটির যেকোনো একটি পদ্ধতি ব্যবহার করুন:',
  ],
  'orderImport.multiColSku': ['Product SKU', 'Product SKU'],
  'orderImport.multiColQty': ['Quantity', 'Quantity'],
  'orderImport.multiColPacks': ['Goes in the parcel:', 'পার্সেলে যাবে:'],
  'orderImport.multiWay1': ['Commas in one cell, Quantity 1', 'এক ঘরে কমা দিয়ে, Quantity 1'],
  'orderImport.multiWay1Packs': ['1 Blue Tea + 1 Coffee', '1টি Blue Tea + 1টি Coffee'],
  'orderImport.multiWay2': [
    'Write the count inside the cell (x2), Quantity 1',
    'সংখ্যাটি ঘরের ভেতরে লিখুন (x2), Quantity 1',
  ],
  'orderImport.multiWay2Packs': ['1 Blue Tea + 2 Coffee', '1টি Blue Tea + 2টি Coffee'],
  'orderImport.multiWay3': [
    'One row per product, same Order ID',
    'প্রতিটি পণ্যের জন্য আলাদা সারি, একই Order ID',
  ],
  'orderImport.multiWay3Packs': ['1 Blue Tea + 2 Coffee', '1টি Blue Tea + 2টি Coffee'],
  'orderImport.multiWrongTitle': [
    'Wrong: the total number of items in Quantity',
    'ভুল: Quantity-তে মোট পণ্যের সংখ্যা লেখা',
  ],
  'orderImport.multiWrongPacks': [
    '3 Blue Tea + 6 Coffee (9 items, not 3)',
    '3টি Blue Tea + 6টি Coffee (3টি নয়, 9টি পণ্য)',
  ],
  'orderImport.multiWrongWhy': [
    'For 1 Blue Tea + 2 Coffee, keep Quantity at 1 and put the x2 inside the cell. Quantity 3 multiplies every product in the cell by 3.',
    '1টি Blue Tea + 2টি Coffee-র জন্য Quantity 1 রাখুন এবং x2 ঘরের ভেতরে লিখুন। Quantity 3 দিলে ঘরের প্রতিটি পণ্য 3 গুণ হয়ে যায়।',
  ],
  'orderImport.multiFoot': [
    'Write every SKU exactly as in your product list. COD Amount is the total for the whole order: on separate rows, put it on the first row only.',
    'প্রতিটি SKU আপনার পণ্য তালিকায় যেমন আছে ঠিক তেমন লিখুন। COD Amount পুরো অর্ডারের মোট টাকা: আলাদা সারিতে লিখলে শুধু প্রথম সারিতে দিন।',
  ],
  'orderImport.reviewClose': ['Close', 'বন্ধ করুন'],
  'orderImport.reviewOpen': ['Open the check result', 'যাচাইয়ের ফলাফল খুলুন'],
});
