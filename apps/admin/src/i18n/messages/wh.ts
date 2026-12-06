import { defineMessages } from '../define';

export const wh = defineMessages({
  'warehouseWarehouseFormPanel.cancel': ['Cancel', 'বাতিল'],
  'warehouseWarehouseFormPanel.shipsCustomerOrders': [
    'Ships customer orders',
    'গ্রাহকের অর্ডার পাঠায়',
  ],
  'warehouseWarehouseFormPanel.activeReceivesStockAndShips': [
    'Active — receives stock and ships',
    'সক্রিয় — স্টক গ্রহণ করে ও পাঠায়',
  ],
  'warehouseWarehouseFormPanel.inactiveNotInUse': [
    'Inactive — not in use',
    'নিষ্ক্রিয় — ব্যবহারে নেই',
  ],
  'warehouseWarehouseFormPanel.maintenanceTemporarilyNotOperating': [
    'Maintenance — temporarily not operating',
    'রক্ষণাবেক্ষণ — সাময়িকভাবে বন্ধ',
  ],
  'warehouseWarehouseFormPanel.warehouseCreatedWithAMain': [
    'Warehouse {code} created, with a MAIN zone and a FLOOR bin.',
    'ওয়্যারহাউস {code} তৈরি হয়েছে, একটি MAIN জোন ও একটি FLOOR বিনসহ।',
  ],
  'warehouseWarehouseFormPanel.edit': ['Edit', 'সম্পাদনা'],
  'warehouseWarehouseFormPanel.newWarehouse': ['New warehouse', 'নতুন ওয়্যারহাউস'],
  'warehouseWarehouseFormPanel.edit2': ['Edit {code}', '{code} সম্পাদনা'],
  'warehouseWarehouseFormPanel.saving': ['Saving…', 'সংরক্ষণ হচ্ছে…'],
  'warehouseWarehouseFormPanel.noChanges': ['No changes', 'কোনো পরিবর্তন নেই'],
  'warehouseWarehouseFormPanel.saveChanges': ['Save changes', 'পরিবর্তন সংরক্ষণ করুন'],
  'warehouseWarehouseFormPanel.createWarehouse': ['Create warehouse', 'ওয়্যারহাউস তৈরি করুন'],
  'warehouseWarehouseFormPanel.theCodeIsFixedSettings': [
    'The code is fixed — settings, manifests and pick sheets all refer to it. Everything else here is safe to change; none of it moves stock.',
    'কোডটি স্থির — সেটিংস, ম্যানিফেস্ট ও পিক শিট সবই এটি দিয়ে চেনে। এখানকার বাকি সবকিছু নিরাপদে বদলানো যায়; এতে কোনো স্টক নড়ে না।',
  ],
  'warehouseWarehouseFormPanel.aNewBuildingStartsWith': [
    'A new building starts with a MAIN zone and a FLOOR bin so it can receive stock immediately. Location tracking starts off; turn it on from Bins once the shelving is laid out.',
    'নতুন বিল্ডিং একটি MAIN জোন ও একটি FLOOR বিন নিয়ে শুরু হয়, যাতে সঙ্গে সঙ্গে স্টক গ্রহণ করতে পারে। লোকেশন ট্র্যাকিং শুরুতে বন্ধ থাকে; শেলফের বিন্যাস হয়ে গেলে বিন থেকে চালু করুন।',
  ],
  'warehouseWarehouseFormPanel.code': ['Code', 'কোড'],
  'warehouseWarehouseFormPanel.immutableTheNaturalKeyOther': [
    'Immutable — the natural key other settings point at.',
    'অপরিবর্তনীয় — অন্য সেটিংস যে মূল কী দিয়ে এটিকে চেনে।',
  ],
  'warehouseWarehouseFormPanel.uppercaseLettersDigitsAndDashes': [
    'Uppercase letters, digits and dashes, 2–32 characters. e.g. CCU-01',
    'বড় হাতের অক্ষর, সংখ্যা ও ড্যাশ, 2–32 অক্ষর। যেমন CCU-01',
  ],
  'warehouseWarehouseFormPanel.uppercaseAZ09': [
    'Uppercase A–Z, 0–9 and dashes only, 2–32 characters.',
    'শুধু বড় হাতের A–Z, 0–9 ও ড্যাশ, 2–32 অক্ষর।',
  ],
  'warehouseWarehouseFormPanel.name': ['Name', 'নাম'],
  'warehouseWarehouseFormPanel.whatPeopleCallTheBuilding': [
    'What people call the building.',
    'মানুষ বিল্ডিংটিকে যে নামে ডাকে।',
  ],
  'warehouseWarehouseFormPanel.bangaloreFulfilmentCentre': [
    'Bangalore fulfilment centre',
    'ব্যাঙ্গালোর ফুলফিলমেন্ট সেন্টার',
  ],
  'warehouseWarehouseFormPanel.status': ['Status', 'স্ট্যাটাস'],
  'warehouseWarehouseFormPanel.onlyActiveWarehousesAreOffered': [
    'Only ACTIVE warehouses are offered for receiving and picking.',
    'শুধু ACTIVE ওয়্যারহাউসই স্টক গ্রহণ ও পিকিংয়ের জন্য দেখানো হয়।',
  ],
  'warehouseWarehouseFormPanel.country': ['Country', 'দেশ'],
  'warehouseWarehouseFormPanel.isoTwoLetterCode': ['ISO two-letter code.', 'ISO দুই-অক্ষরের কোড।'],
  'warehouseWarehouseFormPanel.exactlyTwoLetters': ['Exactly two letters.', 'ঠিক দুটি অক্ষর।'],
  'warehouseWarehouseFormPanel.timezone': ['Timezone', 'টাইমজোন'],
  'warehouseWarehouseFormPanel.drivesTheLocalHourOn': [
    'Drives the local hour on anything scheduled here.',
    'এখানে নির্ধারিত যেকোনো কিছুর স্থানীয় ঘণ্টা ঠিক করে।',
  ],
  'warehouseWarehouseFormPanel.ordersCanShipFromHere': [
    'Orders can ship from here',
    'এখান থেকে অর্ডার পাঠানো যায়',
  ],
  'warehouseWarehouseFormPanel.intakeOnlyStockHereIs': [
    'Intake only — stock here is not sellable',
    'শুধু গ্রহণ — এখানকার স্টক বিক্রয়যোগ্য নয়',
  ],
  'warehouseWarehouseFormPanel.leaveThisOnForA': [
    'Leave this on for a normal warehouse. Turn it OFF for an intake-only site such as our Bangladesh warehouse: stock waiting there is real and on hand, and must not be offered to customers in India until it lands and is counted.',
    'সাধারণ ওয়্যারহাউসের জন্য এটি চালু রাখুন। আমাদের বাংলাদেশ ওয়্যারহাউসের মতো শুধু-গ্রহণের জায়গার জন্য বন্ধ করুন: সেখানে অপেক্ষারত স্টক আসল ও হাতে আছে, কিন্তু ভারতে পৌঁছে গণনা না হওয়া পর্যন্ত গ্রাহকদের কাছে অফার করা যাবে না।',
  ],
  'warehouseBinsBinIdBinDetail.allBins': ['All bins', 'সব বিন'],
  'warehouseBinsBinIdBinDetail.movementsForThisBin': [
    'Movements for this bin',
    'এই বিনের মুভমেন্ট',
  ],
  'warehouseBinsBinIdBinDetail.reservedForPicks': ['reserved for picks', 'পিকের জন্য রিজার্ভ করা'],
  'warehouseBinsBinIdBinDetail.product': ['Product', 'পণ্য'],
  'warehouseBinsBinIdBinDetail.client': ['Client', 'ক্লায়েন্ট'],
  'warehouseBinsBinIdBinDetail.batch': ['Batch', 'ব্যাচ'],
  'warehouseBinsBinIdBinDetail.onHand': ['On hand', 'হাতে আছে'],
  'warehouseBinsBinIdBinDetail.reserved': ['Reserved', 'রিজার্ভ করা'],
  'warehouseBinsBinIdBinDetail.lastMoved': ['Last moved', 'সর্বশেষ সরানো'],
  'warehouseBinsBinIdBinDetail.adjust': ['Adjust', 'সমন্বয়'],
  'warehouseBinsBinIdBinDetail.warehouse': ['Warehouse', 'ওয়্যারহাউস'],
  'warehouseBinsBinIdBinDetail.bins': ['Bins', 'বিন'],
  'warehouseBinsBinIdBinDetail.bin': ['Bin', 'বিন'],
  'warehouseBinsBinIdBinDetail.bin2': ['Bin {code}', 'বিন {code}'],
  'warehouseBinsBinIdBinDetail.whatThisBinHolds': ['What this bin holds.', 'এই বিনে যা আছে।'],
  'warehouseBinsBinIdBinDetail.thisBinIsEmpty': ['This bin is empty', 'এই বিনটি খালি'],
  'warehouseBinsBinIdBinDetail.nothingIsOnHandOr': [
    'Nothing is on hand or reserved here.',
    'এখানে কিছু হাতে নেই বা রিজার্ভ করা নেই।',
  ],
  'warehouseBinsBinIdBinDetail.returnOrScrap': ['Return or scrap', 'ফেরত বা স্ক্র্যাপ'],
  'warehouseBinsBinContentsOverview.allWarehouses': ['All warehouses', 'সব ওয়্যারহাউস'],
  'warehouseBinsBinContentsOverview.allTypes': ['All types', 'সব ধরন'],
  'warehouseBinsBinContentsOverview.allClients': ['All clients', 'সব ক্লায়েন্ট'],
  'warehouseBinsBinContentsOverview.locationTrackingOffStockWith': [
    'location tracking off — stock with no recorded shelf is in FLOOR',
    'লোকেশন ট্র্যাকিং বন্ধ — যে স্টকের শেলফ রেকর্ড নেই তা FLOOR-এ আছে',
  ],
  'warehouseBinsBinContentsOverview.zone': ['zone {value}', 'জোন {value}'],
  'warehouseBinsBinContentsOverview.notPickable': ['not pickable', 'পিক করা যায় না'],
  'warehouseBinsBinContentsOverview.empty': ['Empty', 'খালি'],
  'warehouseBinsBinContentsOverview.reservedForPicks': [
    'reserved for picks',
    'পিকের জন্য রিজার্ভ করা',
  ],
  'warehouseBinsBinContentsOverview.moreLineOpen': [
    '{linesNotShown} more line{value} — open {code}',
    'আরও {linesNotShown}টি লাইন{value} — {code} খুলুন',
  ],
  'warehouseBinsBinContentsOverview.product': ['Product', 'পণ্য'],
  'warehouseBinsBinContentsOverview.client': ['Client', 'ক্লায়েন্ট'],
  'warehouseBinsBinContentsOverview.batch': ['Batch', 'ব্যাচ'],
  'warehouseBinsBinContentsOverview.onHand': ['On hand', 'হাতে আছে'],
  'warehouseBinsBinContentsOverview.reserved': ['Reserved', 'রিজার্ভ করা'],
  'warehouseBinsBinContentsOverview.deletedProduct': ['Deleted product', 'মুছে ফেলা পণ্য'],
  'warehouseBinsBinContentsOverview.expires': ['expires {value}', 'মেয়াদ শেষ {value}'],
  'warehouseBinsBinContentsOverview.whatSInEveryBin': [
    "What's in every bin",
    'প্রতিটি বিনে কী আছে',
  ],
  'warehouseBinsBinContentsOverview.eachBinWithTheProduct': [
    'Each bin with the product, client and batch on it. Returns-hold, damaged and in-transit stock is shown but cannot be sold.',
    'প্রতিটি বিনে পণ্য, ক্লায়েন্ট ও ব্যাচসহ। রিটার্ন-হোল্ড, ক্ষতিগ্রস্ত ও ইন-ট্রানজিট স্টক দেখানো হয় কিন্তু বিক্রি করা যায় না।',
  ],
  'warehouseBinsBinContentsOverview.warehouse': ['Warehouse', 'ওয়্যারহাউস'],
  'warehouseBinsBinContentsOverview.binType': ['Bin type', 'বিনের ধরন'],
  'warehouseBinsBinContentsOverview.productSkuOrBatch': [
    'Product, SKU or batch',
    'পণ্য, SKU বা ব্যাচ',
  ],
  'warehouseBinsBinContentsOverview.eGKrtRedL': ['e.g. KRT-RED-L', 'যেমন KRT-RED-L'],
  'warehouseBinsBinContentsOverview.noWarehousesYet': [
    'No warehouses yet',
    'এখনও কোনো ওয়্যারহাউস নেই',
  ],
  'warehouseBinsBinContentsOverview.nothingMatches': ['Nothing matches', 'কিছু মেলেনি'],
  'warehouseBinsBinContentsOverview.createAWarehouseBelowIt': [
    'Create a warehouse below; it gets a FLOOR bin automatically.',
    'নিচে একটি ওয়্যারহাউস তৈরি করুন; এটি স্বয়ংক্রিয়ভাবে একটি FLOOR বিন পায়।',
  ],
  'warehouseBinsBinContentsOverview.clearAFilterToSee': [
    'Clear a filter to see every bin again.',
    'সব বিন আবার দেখতে একটি ফিল্টার সরান।',
  ],
  'warehouseBinsBinContentsOverview.filtersApplyToTheLines': [
    'Filters apply to the lines shown here. ',
    'ফিল্টার এখানে দেখানো লাইনগুলোর ওপর প্রযোজ্য। ',
  ],
  'warehouseBinsBinLinePicker.chooseAFromBinFirst': [
    '— choose a From bin first —',
    '— আগে From বিন বেছে নিন —',
  ],
  'warehouseBinsBinLinePicker.showingTheFirstOfMove': [
    'Showing the first {length} of {value}. Move in smaller batches, or move the whole bin.',
    '{value}-এর মধ্যে প্রথম {length}টি দেখানো হচ্ছে। ছোট ব্যাচে সরান, অথবা পুরো বিনটি সরান।',
  ],
  'warehouseBinsBinLinePicker.product': ['Product', 'পণ্য'],
  'warehouseBinsBinLinePicker.loading': ['— loading —', '— লোড হচ্ছে —'],
  'warehouseBinsBinLinePicker.thisBinIsEmpty': ['— this bin is empty —', '— এই বিনটি খালি —'],
  'warehouseBinsBinLinePicker.chooseAProduct': ['— choose a product —', '— একটি পণ্য বেছে নিন —'],
  'warehouseBinsBinOpsPanel.choose': ['Choose…', 'বেছে নিন…'],
  'warehouseBinsBinOpsPanel.sourceAndDestinationAreThe': [
    'Source and destination are the same bin — nothing to move.',
    'উৎস ও গন্তব্য একই বিন — সরানোর কিছু নেই।',
  ],
  'warehouseBinsBinOpsPanel.isNotPickableStockMoved': [
    '{code} is not pickable. Stock moved there stays counted but stops being sellable, and orders will not allocate against it.',
    '{code} পিক করা যায় না। সেখানে সরানো স্টক গোনা হয় কিন্তু বিক্রয়যোগ্য থাকে না, এবং অর্ডার তার বিপরীতে বরাদ্দ করবে না।',
  ],
  'warehouseBinsBinOpsPanel.theSourceBinSFloor': [
    'The source bin’s FLOOR pile counts too — this is how you shelve stock that was received before tracking was switched on.',
    'উৎস বিনের FLOOR স্তূপও গোনা হয় — ট্র্যাকিং চালুর আগে যে স্টক এসেছিল তা এভাবেই শেলফে তোলা হয়।',
  ],
  'warehouseBinsBinOpsPanel.from': ['From', 'From'],
  'warehouseBinsBinOpsPanel.product': ['Product', 'পণ্য'],
  'warehouseBinsBinOpsPanel.qty': ['Qty', 'পরিমাণ'],
  'warehouseBinsBinOpsPanel.to': ['To', 'To'],
  'warehouseBinsBinOpsPanel.remove': ['Remove', 'সরান'],
  'warehouseBinsBinOpsPanel.addALine': ['Add a line', 'লাইন যোগ করুন'],
  'warehouseBinsBinOpsPanel.doThisOnceTheGoods': [
    'Do this once the goods have physically been carried across — the record follows the shelf, and a picker sent to the new bin needs to find them there.',
    'মালপত্র সত্যিই বহন করে নেওয়ার পর এটি করুন — রেকর্ড শেলফকে অনুসরণ করে, আর নতুন বিনে পাঠানো পিকারকে সেখানেই সেগুলো পেতে হবে।',
  ],
  'warehouseBinsBinOpsPanel.collapseItsBinsIntoFloor': [
    'Collapse its bins into FLOOR',
    'এর বিনগুলো FLOOR-এ গুটিয়ে ফেলুন',
  ],
  'warehouseBinsBinOpsPanel.reShelvedUnitSAcross': [
    'Re-shelved {unitsMoved} unit(s) across {linesMoved} line(s).',
    '{linesMoved}টি লাইনে {unitsMoved}টি ইউনিট আবার শেলফে সাজানো হয়েছে।',
  ],
  'warehouseBinsBinOpsPanel.moveStockBetweenBins': [
    'Move stock between bins',
    'বিনের মধ্যে স্টক সরান',
  ],
  'warehouseBinsBinOpsPanel.reShelvingTheBatchNever': [
    'Re-shelving. The batch never changes — a move answers where something is, not what it is.',
    'আবার শেলফে সাজানো। ব্যাচ কখনো বদলায় না — সরানো বলে কোনো কিছু কোথায় আছে, সেটা কী তা নয়।',
  ],
  'warehouseBinsBinOpsPanel.warehouse': ['Warehouse', 'ওয়্যারহাউস'],
  'warehouseBinsBinOpsPanel.emptyOneBinIntoAnother': [
    'Empty one bin into another',
    'এক বিন অন্য বিনে খালি করুন',
  ],
  'warehouseBinsBinOpsPanel.everythingCurrentlyStandingInThe': [
    'Everything currently standing in the source bin, in one transaction. You do not list the contents — the server reads them.',
    'উৎস বিনে এখন যা আছে সব, একটি ট্রানজ্যাকশনে। আপনি বিষয়বস্তুর তালিকা দেন না — সার্ভার নিজেই পড়ে নেয়।',
  ],
  'warehouseBinsBinOpsPanel.moveTheWholeBin': ['Move the whole bin', 'পুরো বিনটি সরান'],
  'warehouseBinsBinOpsPanel.moving': ['Moving…', 'সরানো হচ্ছে…'],
  'warehouseBinsBinOpsPanel.applyAListOfMoves': [
    'Apply a list of moves',
    'সরানোর তালিকা প্রয়োগ করুন',
  ],
  'warehouseBinsBinOpsPanel.allOfItCommitsOr': [
    'All of it commits or none of it does. A half-applied re-shelving is worse than none, because nobody can tell which half went through.',
    'সব কমিট হয় নয়তো কিছুই হয় না। অর্ধেক প্রয়োগ হওয়া শেলফ-পুনর্বিন্যাস না হওয়ার চেয়েও খারাপ, কারণ কোন অর্ধেক হয়েছে তা কেউ বলতে পারে না।',
  ],
  'warehouseBinsBinOpsPanel.fromBin': ['From bin', 'From বিন'],
  'warehouseBinsBinOpsPanel.quantity': ['Quantity', 'পরিমাণ'],
  'warehouseBinsBinOpsPanel.toBin': ['To bin', 'To বিন'],
  'warehouseBinsBinOpsPanel.applyingLineS': [
    'Applying {length} line(s)',
    '{length}টি লাইন প্রয়োগ হচ্ছে',
  ],
  'warehouseBinsBinOpsPanel.unitSAreMovingIn': [
    '{bulkUnits} unit(s) are moving in one transaction.',
    '{bulkUnits}টি ইউনিট একটি ট্রানজ্যাকশনে সরছে।',
  ],
  'warehouseBinsBinOpsPanel.applyLineS': ['Apply {length} line(s)', '{length}টি লাইন প্রয়োগ করুন'],
  'warehouseBinsBinOpsPanel.applying': ['Applying…', 'প্রয়োগ হচ্ছে…'],
  'warehouseBinsBinOpsPanel.unitSWillMove': [
    '{bulkUnits} unit(s) will move.',
    '{bulkUnits}টি ইউনিট সরবে।',
  ],
  'warehouseBinsBinOpsPanel.everyLineNeedsAClient': [
    'Every line needs a client, variant, batch, a whole quantity of at least one, and two different bins.',
    'প্রতিটি লাইনে ক্লায়েন্ট, ভ্যারিয়েন্ট, ব্যাচ, কমপক্ষে একটি পূর্ণসংখ্যার পরিমাণ এবং দুটি ভিন্ন বিন লাগে।',
  ],
  'warehouseBinsBinOpsPanel.everyUnitStandingInThe': [
    'Every unit standing in the source bin is recorded as moved to the destination. Batches, quantities and expiry are untouched, and moving it back is the same action in reverse.',
    'উৎস বিনে থাকা প্রতিটি ইউনিট গন্তব্যে সরানো হিসেবে রেকর্ড হয়। ব্যাচ, পরিমাণ ও মেয়াদ অপরিবর্তিত থাকে, আর ফিরিয়ে আনা একই অ্যাকশনের উল্টোটা।',
  ],
  'warehouseBinsBinOpsPanel.moveIt': ['Move it', 'সরান'],
  'warehouseBinsBinsIndex.createAZone': ['Create a zone', 'জোন তৈরি করুন'],
  'warehouseBinsBinsIndex.choose': ['Choose…', 'বেছে নিন…'],
  'warehouseBinsBinsIndex.fillAllThreeToSee': [
    'Fill all three to see the bin code — e.g. A + 1 + 3 becomes',
    'বিন কোড দেখতে তিনটিই পূরণ করুন — যেমন A + 1 + 3 হয়ে যায়',
  ],
  'warehouseBinsBinsIndex.alreadyExists': ['already exists{value}.', 'ইতিমধ্যে আছে{value}।'],
  'warehouseBinsBinsIndex.willBeCreatedAs': ['Will be created as', 'এভাবে তৈরি হবে'],
  'warehouseBinsBinsIndex.addAZone': ['Add a zone', 'জোন যোগ করুন'],
  'warehouseBinsBinsIndex.bin': ['Bin', 'বিন'],
  'warehouseBinsBinsIndex.zone': ['Zone', 'জোন'],
  'warehouseBinsBinsIndex.type': ['Type', 'ধরন'],
  'warehouseBinsBinsIndex.pickable': ['Pickable', 'পিক করা যায়'],
  'warehouseBinsBinsIndex.onHand': ['On hand', 'হাতে আছে'],
  'warehouseBinsBinsIndex.noBinsYet': ['No bins yet.', 'এখনও কোনো বিন নেই।'],
  'warehouseBinsBinsIndex.theOffStateBinStock': [
    'the off-state bin — stock with no recorded location',
    'অফ-স্টেট বিন — যে স্টকের লোকেশন রেকর্ড নেই',
  ],
  'warehouseBinsBinsIndex.no': ['No', 'না'],
  'warehouseBinsBinsIndex.empty': ['Empty', 'খালি'],
  'warehouseBinsBinsIndex.remove': ['Remove', 'সরান'],
  'warehouseBinsBinsIndex.cancel': ['Cancel', 'বাতিল'],
  'warehouseBinsBinsIndex.storageTheNormalShelf': [
    'Storage — the normal shelf',
    'স্টোরেজ — সাধারণ শেলফ',
  ],
  'warehouseBinsBinsIndex.picking': ['Picking', 'পিকিং'],
  'warehouseBinsBinsIndex.receiving': ['Receiving', 'রিসিভিং'],
  'warehouseBinsBinsIndex.packing': ['Packing', 'প্যাকিং'],
  'warehouseBinsBinsIndex.returnsHoldNotPickable': [
    'Returns hold — not pickable',
    'রিটার্ন হোল্ড — পিক করা যায় না',
  ],
  'warehouseBinsBinsIndex.damagedNotPickableReturnsKept': [
    'Damaged — not pickable (returns kept aside go here)',
    'ক্ষতিগ্রস্ত — পিক করা যায় না (আলাদা করে রাখা রিটার্ন এখানে যায়)',
  ],
  'warehouseBinsBinsIndex.quarantineNotPickable': [
    'Quarantine — not pickable',
    'কোয়ারেন্টাইন — পিক করা যায় না',
  ],
  'warehouseBinsBinsIndex.zoneCreated': ['Zone {value} created', 'জোন {value} তৈরি হয়েছে'],
  'warehouseBinsBinsIndex.binCreated': ['Bin {code} created', 'বিন {code} তৈরি হয়েছে'],
  'warehouseBinsBinsIndex.locationTrackingOnReceivingWill': [
    'Location tracking on — receiving will now ask where goods were put',
    'লোকেশন ট্র্যাকিং চালু — এখন থেকে স্টক গ্রহণের সময় জিজ্ঞেস করা হবে মালপত্র কোথায় রাখা হলো',
  ],
  'warehouseBinsBinsIndex.locationTrackingOffReceivingWill': [
    'Location tracking off — receiving will stop asking. Nothing moved.',
    'লোকেশন ট্র্যাকিং বন্ধ — স্টক গ্রহণের সময় আর জিজ্ঞেস করা হবে না। কিছুই সরেনি।',
  ],
  'warehouseBinsBinsIndex.loadingWarehouses': ['Loading warehouses', 'ওয়্যারহাউস লোড হচ্ছে'],
  'warehouseBinsBinsIndex.bins': ['Bins', 'বিন'],
  'warehouseBinsBinsIndex.whereStockPhysicallySitsAnd': [
    'Where stock physically sits and what is in each bin. The layout and the tracking switch are further down.',
    'স্টক ভৌতভাবে কোথায় আছে এবং প্রতিটি বিনে কী আছে। বিন্যাস ও ট্র্যাকিং সুইচ আরও নিচে আছে।',
  ],
  'warehouseBinsBinsIndex.warehouse': ['Warehouse', 'ওয়্যারহাউস'],
  'warehouseBinsBinsIndex.locationTracking': ['Location tracking', 'লোকেশন ট্র্যাকিং'],
  'warehouseBinsBinsIndex.onReceivingAsksWhichBin': [
    'On — receiving asks which bin the goods went into, and pick sheets name a shelf.',
    'চালু — স্টক গ্রহণের সময় জিজ্ঞেস করা হয় মালপত্র কোন বিনে গেছে, আর পিক শিটে শেলফের নাম থাকে।',
  ],
  'warehouseBinsBinsIndex.offEverythingGoesToFloor': [
    'Off — everything goes to FLOOR and pick sheets name no location. Receiving can still note one, but it is only a note.',
    'বন্ধ — সবকিছু FLOOR-এ যায় এবং পিক শিটে কোনো লোকেশনের নাম থাকে না। স্টক গ্রহণে একটি উল্লেখ করা যায়, তবে সেটি কেবল নোট।',
  ],
  'warehouseBinsBinsIndex.turningItOffStopsThe': [
    'Turning it off stops the system asking. It does NOT collapse the bins you have built — everything stays exactly where it is recorded.',
    'বন্ধ করলে সিস্টেম আর জিজ্ঞেস করে না। এটি আপনার বানানো বিনগুলো গুটিয়ে ফেলে না — সবকিছু রেকর্ড অনুযায়ী যেখানে আছে সেখানেই থাকে।',
  ],
  'warehouseBinsBinsIndex.createAtLeastOneBin': [
    'Create at least one bin below before turning this on, otherwise receiving would have nowhere to put anything.',
    'এটি চালু করার আগে নিচে কমপক্ষে একটি বিন তৈরি করুন, নইলে স্টক গ্রহণে কিছু রাখার জায়গা থাকবে না।',
  ],
  'warehouseBinsBinsIndex.turningItOnDoesNot': [
    'Turning it on does not relocate what is already in FLOOR. New receipts go into real bins; the FLOOR pile drains as it is picked, or you move it deliberately.',
    'চালু করলে FLOOR-এ যা আছে তা সরে না। নতুন স্টক আসল বিনে যায়; FLOOR-এর স্তূপ পিক হতে হতে কমে, অথবা আপনি ইচ্ছাকৃতভাবে সরান।',
  ],
  'warehouseBinsBinsIndex.turnTrackingOff': ['Turn tracking off', 'ট্র্যাকিং বন্ধ করুন'],
  'warehouseBinsBinsIndex.turnTrackingOn': ['Turn tracking on', 'ট্র্যাকিং চালু করুন'],
  'warehouseBinsBinsIndex.addABin': ['Add a bin', 'বিন যোগ করুন'],
  'warehouseBinsBinsIndex.theCodeIsBuiltFrom': [
    'The code is built from the three coordinates — you never type it. That is what stops one shelf becoming A-01-03, A-1-3 and a01-03.',
    'কোডটি তিনটি স্থানাঙ্ক থেকে তৈরি হয় — আপনি কখনো টাইপ করেন না। এভাবেই একটি শেলফ A-01-03, A-1-3 ও a01-03 হয়ে যাওয়া ঠেকানো হয়।',
  ],
  'warehouseBinsBinsIndex.noZonesYet': ['No zones yet', 'এখনও কোনো জোন নেই'],
  'warehouseBinsBinsIndex.aBinLivesInA': [
    'A bin lives in a zone. Zones also carry pick order, so a picker walks the building in a sensible sequence.',
    'বিন একটি জোনের মধ্যে থাকে। জোন পিকের ক্রমও ধরে রাখে, যাতে পিকার বিল্ডিংয়ে যুক্তিসঙ্গত ক্রমে হাঁটেন।',
  ],
  'warehouseBinsBinsIndex.aisle': ['Aisle', 'আইল'],
  'warehouseBinsBinsIndex.12Letters': ['1–2 letters', '1–2টি অক্ষর'],
  'warehouseBinsBinsIndex.rack': ['Rack', 'র‍্যাক'],
  'warehouseBinsBinsIndex.shelf': ['Shelf', 'শেলফ'],
  'warehouseBinsBinsIndex.addBin': ['Add bin', 'বিন যোগ করুন'],
  'warehouseBinsBinsIndex.creating': ['Creating…', 'তৈরি হচ্ছে…'],
  'warehouseBinsBinsIndex.binSPlusFloor': [
    '{length} bin(s) plus FLOOR.',
    '{length}টি বিন ও FLOOR।',
  ],
  'warehouseBinsBinsIndex.loadingBins': ['Loading bins', 'বিন লোড হচ্ছে'],
  'warehouseBinsBinsIndex.yes': ['Yes', 'হ্যাঁ'],
  'warehouseBinsBinsIndex.newZone': ['New zone', 'নতুন জোন'],
  'warehouseBinsBinsIndex.createZone': ['Create zone', 'জোন তৈরি করুন'],
  'warehouseBinsBinsIndex.code': ['Code', 'কোড'],
  'warehouseBinsBinsIndex.shortEGMainOr': ['Short, e.g. MAIN or RET', 'ছোট, যেমন MAIN বা RET'],
  'warehouseBinsBinsIndex.name': ['Name', 'নাম'],
  'warehouseBinsBinsIndex.turnTrackingOff2': ['Turn tracking off?', 'ট্র্যাকিং বন্ধ করবেন?'],
  'warehouseBinsBinsIndex.turnTrackingOn2': ['Turn tracking on?', 'ট্র্যাকিং চালু করবেন?'],
  'warehouseBinsBinsIndex.confirm': ['Confirm', 'নিশ্চিত করুন'],
  'warehouseBinsBinsIndex.saving': ['Saving…', 'সংরক্ষণ হচ্ছে…'],
  'warehouseBinsBinsIndex.receivingWillStopAskingWhere': [
    'Receiving will stop asking where goods went, and pick sheets will stop naming a shelf. Nothing moves — every bin and everything in it stays exactly as recorded, and turning this back on restores the prompts.',
    'স্টক গ্রহণে আর জিজ্ঞেস করা হবে না মালপত্র কোথায় গেছে, এবং পিক শিটে শেলফের নামও থাকবে না। কিছুই সরবে না — প্রতিটি বিন ও তার ভেতরের সবকিছু রেকর্ড অনুযায়ী যেমন আছে তেমনই থাকবে, আর আবার চালু করলে প্রম্পট ফিরে আসবে।',
  ],
  'warehouseBinsBinsIndex.receivingWillStartAskingWhich': [
    'Receiving will start asking which bin goods went into, and pick sheets will name a shelf. Stock already in FLOOR is not relocated: it drains as it is picked, or you move it deliberately.',
    'স্টক গ্রহণে এখন থেকে জিজ্ঞেস করা হবে মালপত্র কোন বিনে গেছে, এবং পিক শিটে শেলফের নাম থাকবে। FLOOR-এ থাকা স্টক সরে না: পিক হতে হতে তা কমে, অথবা আপনি ইচ্ছাকৃতভাবে সরান।',
  ],
  'warehouseBinsBinsIndex.removeThisBin': ['Remove this bin?', 'এই বিনটি সরাবেন?'],
  'warehouseBinsBinsIndex.theBinIsDeletedFrom': [
    "The bin is deleted from this warehouse's layout and cannot be restored — the server refuses while it still holds stock or an active reservation.",
    'বিনটি এই ওয়্যারহাউসের বিন্যাস থেকে মুছে যায় এবং ফিরিয়ে আনা যায় না — যতক্ষণ এতে স্টক বা সক্রিয় রিজার্ভেশন থাকে, সার্ভার তা প্রত্যাখ্যান করে।',
  ],
  'warehouseBinsBinsIndex.removeBin': ['Remove bin', 'বিন সরান'],
  'warehouseCollapseBinCollapseIndex.chooseAWarehouse': [
    'Choose a warehouse…',
    'একটি ওয়্যারহাউস বেছে নিন…',
  ],
  'warehouseCollapseBinCollapseIndex.putBackLineS': [
    'Put back {restoredLines} line(s).',
    '{restoredLines}টি লাইন ফিরিয়ে দেওয়া হয়েছে।',
  ],
  'warehouseCollapseBinCollapseIndex.taken': ['Taken', 'নেওয়া হয়েছে'],
  'warehouseCollapseBinCollapseIndex.why': ['Why', 'কেন'],
  'warehouseCollapseBinCollapseIndex.lines': ['Lines', 'লাইন'],
  'warehouseCollapseBinCollapseIndex.units': ['Units', 'ইউনিট'],
  'warehouseCollapseBinCollapseIndex.keptUntil': ['Kept until', 'যতদিন রাখা হবে'],
  'warehouseCollapseBinCollapseIndex.noBackupHasBeenTaken': [
    'No backup has been taken for this warehouse — nothing here has been collapsed.',
    'এই ওয়্যারহাউসের কোনো ব্যাকআপ নেওয়া হয়নি — এখানে কিছুই গুটিয়ে ফেলা হয়নি।',
  ],
  'warehouseCollapseBinCollapseIndex.restored': ['Restored {value}', 'ফিরিয়ে আনা হয়েছে {value}'],
  'warehouseCollapseBinCollapseIndex.putTheLayoutBack': [
    'Put the layout back',
    'বিন্যাস ফিরিয়ে দিন',
  ],
  'warehouseCollapseBinCollapseIndex.cancel': ['Cancel', 'বাতিল'],
  'warehouseCollapseBinCollapseIndex.putItBack': ['Put it back', 'ফিরিয়ে দিন'],
  'warehouseCollapseBinCollapseIndex.lineSUnitSTaken': [
    '{lineCount} line(s), {totalQty} unit(s), taken {value}.',
    '{lineCount}টি লাইন, {totalQty}টি ইউনিট, নেওয়া হয়েছে {value}।',
  ],
  'warehouseCollapseBinCollapseIndex.thisMergesEveryShelfIn': [
    'This merges every shelf in the warehouse into FLOOR.',
    'এটি ওয়্যারহাউসের প্রতিটি শেলফকে FLOOR-এ মিশিয়ে দেয়।',
  ],
  'warehouseCollapseBinCollapseIndex.collapsedBinSStockLine': [
    'Collapsed {binsCollapsed} bin(s): {rowsMoved} stock line(s), {unitsMoved} unit(s) now in FLOOR. The backup is in the list above and can be put back from there.',
    '{binsCollapsed}টি বিন গুটানো হয়েছে: {rowsMoved}টি স্টক লাইন, {unitsMoved}টি ইউনিট এখন FLOOR-এ। ব্যাকআপ ওপরের তালিকায় আছে এবং সেখান থেকে ফিরিয়ে দেওয়া যায়।',
  ],
  'warehouseCollapseBinCollapseIndex.collapseThisWarehouseSBins': [
    'Collapse this warehouse’s bins',
    'এই ওয়্যারহাউসের বিন গুটিয়ে ফেলুন',
  ],
  'warehouseCollapseBinCollapseIndex.showMeWhatThisWould': [
    'Show me what this would move',
    'কী সরবে তা দেখান',
  ],
  'warehouseCollapseBinCollapseIndex.back': ['← Back', '← ফিরে যান'],
  'warehouseCollapseBinCollapseIndex.collapseBinS': [
    'Collapse {value} bin(s)',
    '{value}টি বিন গুটিয়ে ফেলুন',
  ],
  'warehouseCollapseBinCollapseIndex.whereEveryItemSitsIs': [
    'Where every item sits is about to stop being recorded. Pickers will find stock by searching FLOOR until the shelving is laid out and put away again.',
    'প্রতিটি জিনিস কোথায় আছে তা রেকর্ড করা বন্ধ হতে চলেছে। শেলফের বিন্যাস আবার তৈরি করে স্টক তোলা না হওয়া পর্যন্ত পিকারদের FLOOR খুঁজে স্টক বের করতে হবে।',
  ],
  'warehouseCollapseBinCollapseIndex.min': [
    '{reasonLen} / {minReasonLen} min',
    '{reasonLen} / {minReasonLen} ন্যূনতম',
  ],
  'warehouseCollapseBinCollapseIndex.iUnderstandThisDestroysThe': [
    'I understand this destroys the record of where everything is, and that a restore only recovers stock that has not moved or sold in the meantime.',
    'আমি বুঝেছি এটি সবকিছু কোথায় আছে তার রেকর্ড নষ্ট করে, আর রিস্টোর শুধু সেই স্টকই ফেরায় যা ইতিমধ্যে সরেনি বা বিক্রি হয়নি।',
  ],
  'warehouseCollapseBinCollapseIndex.binSHoldingUnitS': [
    '{binsAffected} bin(s) holding {unitsAffected} unit(s)',
    '{binsAffected}টি বিন, {unitsAffected}টি ইউনিট ধারণ করছে',
  ],
  'warehouseCollapseBinCollapseIndex.collapseAWarehouseSBins': [
    "Collapse a warehouse's bins",
    'ওয়্যারহাউসের বিন গুটিয়ে ফেলুন',
  ],
  'warehouseCollapseBinCollapseIndex.whichWarehouse': ['Which warehouse', 'কোন ওয়্যারহাউস'],
  'warehouseCollapseBinCollapseIndex.warehouse': ['Warehouse', 'ওয়্যারহাউস'],
  'warehouseCollapseBinCollapseIndex.layoutBackups': ['Layout backups', 'বিন্যাসের ব্যাকআপ'],
  'warehouseCollapseBinCollapseIndex.expiredTheSweepWillRemove': [
    'expired — the sweep will remove it',
    'মেয়াদ শেষ — সুইপ এটি সরিয়ে দেবে',
  ],
  'warehouseCollapseBinCollapseIndex.expiresToday': ['expires today', 'আজ মেয়াদ শেষ'],
  'warehouseCollapseBinCollapseIndex.daySLeft': ['{value} day(s) left', 'আর {value} দিন'],
  'warehouseCollapseBinCollapseIndex.putThisLayoutBack': [
    'Put this layout back?',
    'এই বিন্যাস ফিরিয়ে দেবেন?',
  ],
  'warehouseCollapseBinCollapseIndex.bestEffortLineByLine': [
    'Best-effort, line by line. Anything that has sold, moved or been picked since the collapse stays where it is and is listed as skipped — this is a head start, not a rewind.',
    'যথাসাধ্য, লাইন ধরে ধরে। গুটিয়ে ফেলার পর যা বিক্রি হয়েছে, সরেছে বা পিক হয়েছে তা যেখানে আছে সেখানেই থাকে এবং বাদ পড়া হিসেবে তালিকাভুক্ত হয় — এটি একটি শুরু, পুরো পিছিয়ে যাওয়া নয়।',
  ],
  'warehouseCollapseBinCollapseIndex.theRestoreFailed': [
    'The restore failed.',
    'রিস্টোর ব্যর্থ হয়েছে।',
  ],
  'warehouseCollapseBinCollapseIndex.collapse': ['Collapse', 'গুটিয়ে ফেলুন'],
  'warehouseCollapseBinCollapseIndex.couldNotStartTheCollapse': [
    'Could not start the collapse.',
    'গুটিয়ে ফেলা শুরু করা যায়নি।',
  ],
  'warehouseCollapseBinCollapseIndex.theCollapseWasRefused': [
    'The collapse was refused.',
    'গুটিয়ে ফেলা প্রত্যাখ্যাত হয়েছে।',
  ],
  'warehouseCollapseBinCollapseIndex.collapseThisWarehouseSBins2': [
    "Collapse this warehouse's bins",
    'এই ওয়্যারহাউসের বিন গুটিয়ে ফেলুন',
  ],
  'warehouseCollapseBinCollapseIndex.everyShelfMergesIntoFloor': [
    'Every shelf merges into FLOOR. A backup is taken first; goods sell while it is being put back, so a restore recovers what is still here and no more.',
    'প্রতিটি শেলফ FLOOR-এ মিশে যায়। প্রথমে একটি ব্যাকআপ নেওয়া হয়; ফিরিয়ে দেওয়ার সময়ও পণ্য বিক্রি হতে থাকে, তাই রিস্টোরে শুধু যা এখনও আছে তাই ফেরে, তার বেশি নয়।',
  ],
  'warehouseCollapseBinCollapseIndex.giveAReasonOfAt': [
    'Give a reason of at least {value} characters',
    'কমপক্ষে {value} অক্ষরের কারণ দিন',
  ],
  'warehouseCollapseBinCollapseIndex.acknowledgeWhatACollapseDestroys': [
    'Acknowledge what a collapse destroys',
    'গুটিয়ে ফেলা কী নষ্ট করে তা স্বীকার করুন',
  ],
  'warehouseCollapseBinCollapseIndex.whatIsHappeningToThis': [
    'What is happening to this warehouse, and why the layout is being abandoned rather than re-shelved.',
    'এই ওয়্যারহাউসে কী হচ্ছে, এবং কেন বিন্যাস পুনর্বিন্যাসের বদলে ছেড়ে দেওয়া হচ্ছে।',
  ],
  'warehouseCollapseBinCollapseIndex.storedOnTheBackupAnd': [
    'Stored on the backup and on the audit trail. It is the only explanation anyone will have later.',
    'ব্যাকআপে ও অডিট ট্রেলে সংরক্ষিত থাকে। পরে কারো কাছে এটিই একমাত্র ব্যাখ্যা।',
  ],
  'warehouseCollapseBinCollapseIndex.theCodeFromYourEmail': [
    'The code from your email',
    'আপনার ইমেইলের কোড',
  ],
  'warehouseCollapseBinCollapseIndex.typeToConfirm': [
    'Type {warehouseCode} to confirm',
    'নিশ্চিত করতে {warehouseCode} টাইপ করুন',
  ],
  'warehouseConsignmentsIdConsignmentPanel.cancelConsignment': [
    'Cancel consignment',
    'কনসাইনমেন্ট বাতিল করুন',
  ],
  'warehouseConsignmentsIdConsignmentPanel.countItOnTheReceive': [
    'Count it on the receive station →',
    'রিসিভ স্টেশনে গুনুন →',
  ],
  'warehouseConsignmentsIdConsignmentPanel.theStationCannotBeMoved': [
    'The station cannot be moved now. A consignment half-labelled in one country and half in the other cannot be told apart without opening every carton.',
    'স্টেশন এখন আর সরানো যাবে না। এক দেশে অর্ধেক আর অন্য দেশে অর্ধেক লেবেল লাগানো কনসাইনমেন্ট প্রতিটি কার্টন না খুলে আলাদা করা যায় না।',
  ],
  'warehouseConsignmentsIdConsignmentPanel.aLabelWasDamagedOr': [
    'A label was damaged or lost',
    'লেবেল ক্ষতিগ্রস্ত বা হারিয়ে গেছে',
  ],
  'warehouseConsignmentsIdConsignmentPanel.nameTheUnitsOnlyReprinting': [
    'Name the units only. Reprinting the sheet would put a second sticker on every unit, and two boxes claiming to be the same one is not something the ledger can hold — one of them just stops existing. Nothing prints yet: somebody else approves the request, then you print it.',
    'শুধু ইউনিটগুলোর নাম দিন। শিটটি আবার ছাপলে প্রতিটি ইউনিটে দ্বিতীয় স্টিকার লাগবে, আর একই বাক্স দাবি করা দুটি বাক্স খতিয়ান সামলাতে পারে না — একটি আর থাকেই না। এখনও কিছু ছাপা হয়নি: অন্য কেউ অনুরোধটি অনুমোদন করবেন, তারপর আপনি ছাপবেন।',
  ],
  'warehouseConsignmentsIdConsignmentPanel.cancel': ['Cancel', 'বাতিল'],
  'warehouseConsignmentsIdConsignmentPanel.dispatchedStockSitsInThe': [
    "Dispatched stock sits in the Indian warehouse's transit location. It is on hand and cannot be sold until it lands and is counted.",
    'ডিসপ্যাচ করা স্টক ভারতীয় ওয়্যারহাউসের ট্রানজিট লোকেশনে থাকে। এটি হাতে আছে কিন্তু পৌঁছে গণনা না হওয়া পর্যন্ত বিক্রি করা যায় না।',
  ],
  'warehouseConsignmentsIdConsignmentPanel.stillInDhaka': [
    '{left} still in Dhaka',
    '{left}টি এখনও ঢাকায়',
  ],
  'warehouseConsignmentsIdConsignmentPanel.youDoNotHavePermission': [
    'You do not have permission to move stock between warehouses.',
    'ওয়্যারহাউসের মধ্যে স্টক সরানোর অনুমতি আপনার নেই।',
  ],
  'warehouseConsignmentsIdConsignmentPanel.itHasNotBeenCounted': [
    "It has not been counted in Bangladesh. Count it first if you want a number from that stop — or send it on unopened, in which case it travels on the client's declared quantities and India is the only count.",
    'বাংলাদেশে এটি গোনা হয়নি। সেই ধাপ থেকে সংখ্যা চাইলে আগে গুনুন — অথবা না খুলেই পাঠিয়ে দিন, তখন এটি ক্লায়েন্টের ঘোষিত পরিমাণে যাবে আর ভারতই একমাত্র গণনা।',
  ],
  'warehouseConsignmentsIdConsignmentPanel.countItFirst': ['Count it first →', 'আগে গুনুন →'],
  'warehouseConsignmentsIdConsignmentPanel.thereIsNoBangladeshIntake': [
    'There is no Bangladesh intake on this consignment.',
    'এই কনসাইনমেন্টে বাংলাদেশের কোনো ইনটেক নেই।',
  ],
  'warehouseConsignmentsIdConsignmentPanel.nothingRecordedYet': [
    'Nothing recorded yet.',
    'এখনও কিছু রেকর্ড হয়নি।',
  ],
  'warehouseConsignmentsIdConsignmentPanel.keepIt': ['Keep it', 'রেখে দিন'],
  'warehouseConsignmentsIdConsignmentPanel.stockAlreadyBookedInWill': [
    'Stock already booked in will be removed from Skydrop and returned to the client. This is impossible once the goods have left Bangladesh, so it cannot be undone by dispatching later.',
    'ইতিমধ্যে বুক করা স্টক Skydrop থেকে সরিয়ে ক্লায়েন্টকে ফেরত দেওয়া হবে। মালপত্র বাংলাদেশ ছেড়ে গেলে এটি অসম্ভব, তাই পরে ডিসপ্যাচ করে একে ফেরানো যায় না।',
  ],
  'warehouseConsignmentsIdConsignmentPanel.freight': ['Freight', 'ফ্রেইট'],
  'warehouseConsignmentsIdConsignmentPanel.followTheClientSSetting': [
    "Follow the client's setting",
    'ক্লায়েন্টের সেটিং অনুসরণ করুন',
  ],
  'warehouseConsignmentsIdConsignmentPanel.loadingConsignment': [
    'Loading consignment',
    'কনসাইনমেন্ট লোড হচ্ছে',
  ],
  'warehouseConsignmentsIdConsignmentPanel.couldNotLoadThisConsignment': [
    'Could not load this consignment.',
    'এই কনসাইনমেন্ট লোড করা যায়নি।',
  ],
  'warehouseConsignmentsIdConsignmentPanel.labellingMovedTo': [
    'Labelling moved to {value}',
    'লেবেলিং সরানো হয়েছে {value}-এ',
  ],
  'warehouseConsignmentsIdConsignmentPanel.labelSReady': [
    '{labelsLength} label(s) ready',
    '{labelsLength}টি লেবেল প্রস্তুত',
  ],
  'warehouseConsignmentsIdConsignmentPanel.askedToReprintLabelS': [
    'Asked to reprint {serialsLength} label(s) — somebody else has to approve it',
    '{serialsLength}টি লেবেল আবার ছাপার অনুরোধ করা হয়েছে — অন্য কাউকে অনুমোদন করতে হবে',
  ],
  'warehouseConsignmentsIdConsignmentPanel.sentOnUnopenedDeclaredUnit': [
    'Sent on unopened — {unitsDispatched} declared unit(s) on {legReceiptNumber}',
    'না খুলেই পাঠানো হয়েছে — {legReceiptNumber}-এ {unitsDispatched}টি ঘোষিত ইউনিট',
  ],
  'warehouseConsignmentsIdConsignmentPanel.enterHowManyUnitsAre': [
    'Enter how many units are leaving on this shipment.',
    'এই চালানে কতগুলো ইউনিট যাচ্ছে তা লিখুন।',
  ],
  'warehouseConsignmentsIdConsignmentPanel.unitSOnTheirWay': [
    '{unitsDispatched} unit(s) on their way — leg {legReceiptNumber}',
    '{unitsDispatched}টি ইউনিট পথে — লেগ {legReceiptNumber}',
  ],
  'warehouseConsignmentsIdConsignmentPanel.cancelledUnitSRemovedAnd': [
    'Cancelled — {unitsReturned} unit(s) removed and going back to the client',
    'বাতিল — {unitsReturned}টি ইউনিট সরানো হয়েছে এবং ক্লায়েন্টের কাছে ফেরত যাচ্ছে',
  ],
  'warehouseConsignmentsIdConsignmentPanel.cancelledBeforeAnythingArrived': [
    'Cancelled before anything arrived',
    'কিছু পৌঁছানোর আগেই বাতিল',
  ],
  'warehouseConsignmentsIdConsignmentPanel.announced': ['Announced', 'ঘোষিত'],
  'warehouseConsignmentsIdConsignmentPanel.bangladeshIntake': [
    'Bangladesh intake',
    'বাংলাদেশ ইনটেক',
  ],
  'warehouseConsignmentsIdConsignmentPanel.labelling': ['Labelling', 'লেবেলিং'],
  'warehouseConsignmentsIdConsignmentPanel.dispatchToIndia': [
    'Dispatch to India',
    'ভারতে ডিসপ্যাচ',
  ],
  'warehouseConsignmentsIdConsignmentPanel.arrivalInIndia': ['Arrival in India', 'ভারতে আগমন'],
  'warehouseConsignmentsIdConsignmentPanel.arrival': ['Arrival', 'আগমন'],
  'warehouseConsignmentsIdConsignmentPanel.warehouse': ['Warehouse', 'ওয়্যারহাউস'],
  'warehouseConsignmentsIdConsignmentPanel.consignments': ['Consignments', 'কনসাইনমেন্ট'],
  'warehouseConsignmentsIdConsignmentPanel.client': ['Client', 'ক্লায়েন্ট'],
  'warehouseConsignmentsIdConsignmentPanel.route': ['Route', 'রুট'],
  'warehouseConsignmentsIdConsignmentPanel.theirReference': ['Their reference', 'তাদের রেফারেন্স'],
  'warehouseConsignmentsIdConsignmentPanel.expectedArrival': [
    'Expected arrival',
    'প্রত্যাশিত আগমন',
  ],
  'warehouseConsignmentsIdConsignmentPanel.freightBills': [
    'Freight bills ({freightChargesLength})',
    'ফ্রেইট বিল ({freightChargesLength})',
  ],
  'warehouseConsignmentsIdConsignmentPanel.freightBill': ['Freight bill', 'ফ্রেইট বিল'],
  'warehouseConsignmentsIdConsignmentPanel.notRecordedYet': [
    'Not recorded yet',
    'এখনও রেকর্ড হয়নি',
  ],
  'warehouseConsignmentsIdConsignmentPanel.notBillableTheyShippedIt': [
    'Not billable — they shipped it themselves',
    'বিলযোগ্য নয় — তারা নিজেরাই পাঠিয়েছে',
  ],
  'warehouseConsignmentsIdConsignmentPanel.cancelled': ['Cancelled', 'বাতিল'],
  'warehouseConsignmentsIdConsignmentPanel.theJourney': ['The journey', 'যাত্রাপথ'],
  'warehouseConsignmentsIdConsignmentPanel.consignmentJourney': [
    'Consignment journey',
    'কনসাইনমেন্টের যাত্রাপথ',
  ],
  'warehouseConsignmentsIdConsignmentPanel.noIntakeLegThisShould': [
    'No intake leg — this should not happen; check the consignment was declared as VIA_BD.',
    'কোনো ইনটেক লেগ নেই — এমনটা হওয়ার কথা নয়; কনসাইনমেন্টটি VIA_BD হিসেবে ঘোষণা করা হয়েছিল কি না দেখুন।',
  ],
  'warehouseConsignmentsIdConsignmentPanel.handledAtAndSentOn': [
    'Handled at {name} and sent on unopened — India is the only count',
    '{name}-এ হ্যান্ডেল করে না খুলেই পাঠানো হয়েছে — ভারতই একমাত্র গণনা',
  ],
  'warehouseConsignmentsIdConsignmentPanel.countedAt': [
    'Counted {value} at {name}',
    '{name}-এ গোনা হয়েছে {value}',
  ],
  'warehouseConsignmentsIdConsignmentPanel.waitingToBeCountedAt': [
    'Waiting to be counted at {name}',
    '{name}-এ গণনার অপেক্ষায়',
  ],
  'warehouseConsignmentsIdConsignmentPanel.shortOfDeclared': [
    'short of declared',
    'ঘোষিত পরিমাণের চেয়ে কম',
  ],
  'warehouseConsignmentsIdConsignmentPanel.overDeclared': [
    'over declared',
    'ঘোষিত পরিমাণের চেয়ে বেশি',
  ],
  'warehouseConsignmentsIdConsignmentPanel.printedInOnTheStation': [
    'Printed in {value} on {value2} — the station is locked',
    '{value}-এ ছাপা হয়েছে {value2}-এ — স্টেশন লক করা',
  ],
  'warehouseConsignmentsIdConsignmentPanel.noStationChosenOnlyStrict': [
    'No station chosen. Only STRICT-mode SKUs are labelled; the rest are counted in aggregate.',
    'কোনো স্টেশন বাছা হয়নি। শুধু STRICT-মোডের SKU-গুলোতে লেবেল লাগে; বাকিগুলো মোট সংখ্যায় গোনা হয়।',
  ],
  'warehouseConsignmentsIdConsignmentPanel.setToNothingPrintedYet': [
    'Set to {value}, nothing printed yet',
    '{value} সেট করা হয়েছে, এখনও কিছু ছাপা হয়নি',
  ],
  'warehouseConsignmentsIdConsignmentPanel.labellingStation': [
    'Labelling station',
    'লেবেলিং স্টেশন',
  ],
  'warehouseConsignmentsIdConsignmentPanel.nothingToLabelNoSerialised': [
    'Nothing to label — no serialised units are waiting at this station.',
    'লেবেল লাগানোর কিছু নেই — এই স্টেশনে সিরিয়ালযুক্ত কোনো ইউনিট অপেক্ষায় নেই।',
  ],
  'warehouseConsignmentsIdConsignmentPanel.unitSAcrossStrictSku': [
    '{strictUnits} unit(s) across {strictSkus} strict SKU(s) waiting.',
    '{strictSkus}টি strict SKU জুড়ে {strictUnits}টি ইউনিট অপেক্ষায়।',
  ],
  'warehouseConsignmentsIdConsignmentPanel.printLabels': ['Print labels', 'লেবেল ছাপুন'],
  'warehouseConsignmentsIdConsignmentPanel.preparing': ['Preparing…', 'প্রস্তুত হচ্ছে…'],
  'warehouseConsignmentsIdConsignmentPanel.serialsToReprint': [
    'Serials to reprint',
    'আবার ছাপার সিরিয়াল',
  ],
  'warehouseConsignmentsIdConsignmentPanel.scanOrTypeTheSerials': [
    'Scan or type the serials, separated by spaces or commas',
    'সিরিয়াল স্ক্যান করুন বা টাইপ করুন, স্পেস বা কমা দিয়ে আলাদা করে',
  ],
  'warehouseConsignmentsIdConsignmentPanel.why': ['Why', 'কেন'],
  'warehouseConsignmentsIdConsignmentPanel.whatHappenedToTheOriginal': [
    'What happened to the original label?',
    'আসল লেবেলটির কী হয়েছিল?',
  ],
  'warehouseConsignmentsIdConsignmentPanel.askForApproval': ['Ask for approval', 'অনুমোদন চান'],
  'warehouseConsignmentsIdConsignmentPanel.sending': ['Sending…', 'পাঠানো হচ্ছে…'],
  'warehouseConsignmentsIdConsignmentPanel.nothingSentYet': [
    'Nothing sent yet',
    'এখনও কিছু পাঠানো হয়নি',
  ],
  'warehouseConsignmentsIdConsignmentPanel.shipmentSSentALarge': [
    '{length} shipment(s) sent — a large intake can travel in several',
    '{length}টি চালান পাঠানো হয়েছে — বড় ইনটেক কয়েকটি চালানে আসতে পারে',
  ],
  'warehouseConsignmentsIdConsignmentPanel.unitsOfLeaving': [
    'Units of {skuCode} leaving',
    '{skuCode}-এর যত ইউনিট যাচ্ছে',
  ],
  'warehouseConsignmentsIdConsignmentPanel.expectedArrivalInIndia': [
    'Expected arrival in India',
    'ভারতে প্রত্যাশিত আগমন',
  ],
  'warehouseConsignmentsIdConsignmentPanel.forwarderReference': [
    'Forwarder reference',
    'ফরোয়ার্ডারের রেফারেন্স',
  ],
  'warehouseConsignmentsIdConsignmentPanel.optional': ['Optional', 'ঐচ্ছিক'],
  'warehouseConsignmentsIdConsignmentPanel.sendToIndia': ['Send to India', 'ভারতে পাঠান'],
  'warehouseConsignmentsIdConsignmentPanel.sendOnWithoutCounting': [
    'Send on without counting',
    'না গুনেই পাঠিয়ে দিন',
  ],
  'warehouseConsignmentsIdConsignmentPanel.nothingHasArrivedYet': [
    'Nothing has arrived yet',
    'এখনও কিছু পৌঁছায়নি',
  ],
  'warehouseConsignmentsIdConsignmentPanel.shippedDirectByTheClient': [
    'shipped direct by the client',
    'ক্লায়েন্ট সরাসরি পাঠিয়েছে',
  ],
  'warehouseConsignmentsIdConsignmentPanel.leftBangladesh': [
    'left Bangladesh {value}',
    'বাংলাদেশ ছেড়েছে {value}',
  ],
  'warehouseConsignmentsIdConsignmentPanel.counted': [
    ' · counted {value}',
    ' · গোনা হয়েছে {value}',
  ],
  'warehouseConsignmentsIdConsignmentPanel.lostInTransit': ['lost in transit', 'পথে হারিয়ে গেছে'],
  'warehouseConsignmentsIdConsignmentPanel.moreThanWasSent': [
    'more than was sent',
    'যা পাঠানো হয়েছিল তার চেয়ে বেশি',
  ],
  'warehouseConsignmentsIdConsignmentPanel.timeline': ['Timeline', 'টাইমলাইন'],
  'warehouseConsignmentsIdConsignmentPanel.consignmentHistory': [
    'Consignment history',
    'কনসাইনমেন্টের ইতিহাস',
  ],
  'warehouseConsignmentsIdConsignmentPanel.sendItOnWithoutCounting': [
    'Send it on without counting?',
    'গণনা ছাড়াই পাঠিয়ে দেবেন?',
  ],
  'warehouseConsignmentsIdConsignmentPanel.sendToIndia2': ['Send to India?', 'ভারতে পাঠাবেন?'],
  'warehouseConsignmentsIdConsignmentPanel.declaredUnitSIndia': [
    '{declaredUnits} declared unit(s) → India',
    '{declaredUnits}টি ঘোষিত ইউনিট → ভারত',
  ],
  'warehouseConsignmentsIdConsignmentPanel.unitSIndia': [
    '{dispatchUnits} unit(s) → India',
    '{dispatchUnits}টি ইউনিট → ভারত',
  ],
  'warehouseConsignmentsIdConsignmentPanel.itLeavesBangladeshUnopenedOn': [
    'It leaves Bangladesh unopened on the client’s declared quantities and India becomes the only count; once dispatched, the consignment can no longer be cancelled.',
    'এটি ক্লায়েন্টের ঘোষিত পরিমাণে না খুলেই বাংলাদেশ ছেড়ে যায় এবং ভারতই একমাত্র গণনা হয়ে ওঠে; একবার ডিসপ্যাচ হলে কনসাইনমেন্ট আর বাতিল করা যায় না।',
  ],
  'warehouseConsignmentsIdConsignmentPanel.theUnitsLeaveTheBangladesh': [
    'The units leave the Bangladesh count and sit in the Indian warehouse’s transit location until they land; once dispatched, the consignment can no longer be cancelled.',
    'ইউনিটগুলো বাংলাদেশের গণনা থেকে বেরিয়ে যায় এবং পৌঁছানো পর্যন্ত ভারতীয় ওয়্যারহাউসের ট্রানজিট লোকেশনে থাকে; একবার ডিসপ্যাচ হলে কনসাইনমেন্ট আর বাতিল করা যায় না।',
  ],
  'warehouseConsignmentsIdConsignmentPanel.cancel2': [
    'Cancel {consignmentNumber}?',
    '{consignmentNumber} বাতিল করবেন?',
  ],
  'warehouseConsignmentsIdConsignmentPanel.cancelAndReturnTheGoods': [
    'Cancel and return the goods',
    'বাতিল করে মালপত্র ফেরত দিন',
  ],
  'warehouseConsignmentsIdConsignmentPanel.cancelling': ['Cancelling…', 'বাতিল হচ্ছে…'],
  'warehouseConsignmentsIdConsignmentPanel.atLeast10CharactersRecorded': [
    'At least 10 characters — recorded permanently',
    'কমপক্ষে 10 অক্ষর — স্থায়ীভাবে রেকর্ড হয়',
  ],
  'warehouseConsignmentsIdConsignmentPanel.pinnedOnThisConsignment': [
    'pinned on this consignment',
    'এই কনসাইনমেন্টে পিন করা',
  ],
  'warehouseConsignmentsIdConsignmentPanel.fromTheClientSSettings': [
    "from the client's settings",
    'ক্লায়েন্টের সেটিং থেকে',
  ],
  'warehouseConsignmentsIdConsignmentPanel.thePlatformDefault': [
    'the platform default',
    'প্ল্যাটফর্মের ডিফল্ট',
  ],
  'warehouseConsignmentsIdConsignmentPanel.pinClearedApplies': [
    'Pin cleared — {value} applies, {value2}',
    'পিন সরানো হয়েছে — {value} প্রযোজ্য, {value2}',
  ],
  'warehouseConsignmentsIdConsignmentPanel.freightPinnedTo': [
    'Freight pinned to {value}',
    'ফ্রেইট পিন করা হয়েছে {value}-এ',
  ],
  'warehouseConsignmentsIdConsignmentPanel.aBillAlreadyExistsSo': [
    ' A bill already exists, so this is settled: it is what that bill was raised on.',
    ' ইতিমধ্যে একটি বিল আছে, তাই এটি চূড়ান্ত: ওই বিলটি যে মোডে তৈরি হয়েছে সেটিই।',
  ],
  'warehouseConsignmentsIdConsignmentPanel.howThisConsignmentSFreight': [
    "How this consignment's freight is paid for",
    'এই কনসাইনমেন্টের ফ্রেইট কীভাবে পরিশোধ হয়',
  ],
  'warehouseConsignmentsIdLabelReprintRequests.labelReprintRequests': [
    'Label reprint requests',
    'লেবেল আবার ছাপার অনুরোধ',
  ],
  'warehouseConsignmentsIdLabelReprintRequests.aColleague': ['a colleague', 'একজন সহকর্মী'],
  'warehouseConsignmentsIdLabelReprintRequests.askedBy': [
    'Asked by {value} · {value2}',
    'অনুরোধ করেছেন {value} · {value2}',
  ],
  'warehouseConsignmentsIdLabelReprintRequests.decidedBy': [
    '· decided by {value} · {value2}',
    '· সিদ্ধান্ত নিয়েছেন {value} · {value2}',
  ],
  'warehouseConsignmentsIdLabelReprintRequests.somebodyElseHoldingTheReprint': [
    'Somebody else holding the reprint permission has to approve this.',
    'রিপ্রিন্টের অনুমতি আছে এমন অন্য কাউকে এটি অনুমোদন করতে হবে।',
  ],
  'warehouseConsignmentsIdLabelReprintRequests.reject': ['Reject…', 'প্রত্যাখ্যান করুন…'],
  'warehouseConsignmentsIdLabelReprintRequests.printsOnceUntil': [
    'Prints once, until {value}',
    'একবার ছাপা যায়, {value} পর্যন্ত',
  ],
  'warehouseConsignmentsIdLabelReprintRequests.thePersonWhoAsked': [
    'the person who asked',
    'যিনি অনুরোধ করেছেন',
  ],
  'warehouseConsignmentsIdLabelReprintRequests.onlyCanPrintThis': [
    'Only {value} can print this',
    'শুধু {value} এটি ছাপতে পারেন',
  ],
  'warehouseConsignmentsIdLabelReprintRequests.until': [', until {value}', ', {value} পর্যন্ত'],
  'warehouseConsignmentsIdLabelReprintRequests.waitingForApproval': [
    'Waiting for approval',
    'অনুমোদনের অপেক্ষায়',
  ],
  'warehouseConsignmentsIdLabelReprintRequests.approvedReadyToPrint': [
    'Approved — ready to print',
    'অনুমোদিত — ছাপার জন্য প্রস্তুত',
  ],
  'warehouseConsignmentsIdLabelReprintRequests.rejected': ['Rejected', 'প্রত্যাখ্যাত'],
  'warehouseConsignmentsIdLabelReprintRequests.printed': ['Printed', 'ছাপা হয়েছে'],
  'warehouseConsignmentsIdLabelReprintRequests.approvalLapsed': [
    'Approval lapsed',
    'অনুমোদনের মেয়াদ শেষ',
  ],
  'warehouseConsignmentsIdLabelReprintRequests.labelSReadyToReprint': [
    '{labelsLength} label(s) ready to reprint',
    '{labelsLength}টি লেবেল আবার ছাপার জন্য প্রস্তুত',
  ],
  'warehouseConsignmentsIdLabelReprintRequests.couldNotLoadTheReprint': [
    'Could not load the reprint requests: {value}',
    'রিপ্রিন্টের অনুরোধ লোড করা যায়নি: {value}',
  ],
  'warehouseConsignmentsIdLabelReprintRequests.approving': ['Approving…', 'অনুমোদন হচ্ছে…'],
  'warehouseConsignmentsIdLabelReprintRequests.approve': ['Approve', 'অনুমোদন করুন'],
  'warehouseConsignmentsIdLabelReprintRequests.preparing': ['Preparing…', 'প্রস্তুত হচ্ছে…'],
  'warehouseConsignmentsIdLabelReprintRequests.printTheseLabels': [
    'Print these labels',
    'এই লেবেলগুলো ছাপুন',
  ],
  'warehouseConsignmentsIdLabelReprintRequests.approveThisReprint': [
    'Approve this reprint?',
    'এই রিপ্রিন্ট অনুমোদন করবেন?',
  ],
  'warehouseConsignmentsIdLabelReprintRequests.rejectThisReprint': [
    'Reject this reprint?',
    'এই রিপ্রিন্ট প্রত্যাখ্যান করবেন?',
  ],
  'warehouseConsignmentsIdLabelReprintRequests.nothingIsPrintedAndThe': [
    'Nothing is printed, and the person who asked reads your reason.',
    'কিছু ছাপা হয় না, এবং যিনি অনুরোধ করেছেন তিনি আপনার কারণ পড়বেন।',
  ],
  'warehouseConsignmentsIdLabelReprintRequests.reject2': ['Reject', 'প্রত্যাখ্যান'],
  'warehouseConsignmentsIdLabelReprintRequests.whyNot': ['Why not', 'কেন নয়'],
  'warehouseConsignmentsIdLabelReprintRequests.whyNotThePersonWho': [
    'Why not? The person who asked reads this.',
    'কেন নয়? যিনি অনুরোধ করেছেন তিনি এটি পড়বেন।',
  ],
  'warehouseConsignmentsIdLabelReprintRequests.printTheseLabels2': [
    'Print these labels?',
    'এই লেবেলগুলো ছাপবেন?',
  ],
  'warehouseConsignmentsIdLabelReprintRequests.theApprovalIsUsedUp': [
    'The approval is used up by this print: the same labels cannot be printed again without a new request.',
    'এই ছাপায় অনুমোদনটি ব্যবহৃত হয়ে যায়: নতুন অনুরোধ ছাড়া একই লেবেল আবার ছাপা যাবে না।',
  ],
  'warehouseConsignmentsIdLabelSheet.india': ['India', 'ভারত'],
  'warehouseConsignmentsIdLabelSheet.bangladesh': ['Bangladesh', 'বাংলাদেশ'],
  'warehouseConsignmentsIdLabelSheet.printedInTheStationIs': [
    'Printed in {value}. The station is now locked for this consignment.',
    '{value}-এ ছাপা হয়েছে। এই কনসাইনমেন্টের জন্য স্টেশন এখন লক করা।',
  ],
  'warehouseConsignmentsIdLabelSheet.sendToPrinter': ['Send to printer', 'প্রিন্টারে পাঠান'],
  'warehouseConsignmentsIdLabelSheet.done': ['Done', 'সম্পন্ন'],
  'warehouseConsignmentsIdLabelSheet.exp': ['exp {value}', 'মেয়াদ {value}'],
  'warehouseConsignmentsIdSteps.expectedNotYetCounted': [
    '{expected} expected, not yet counted',
    '{expected}টি প্রত্যাশিত, এখনও গোনা হয়নি',
  ],
  'warehouseConsignmentsIdSteps.of': ['{counted} of {expected}', '{expected}-এর মধ্যে {counted}'],
  'warehouseConsignmentsConsignmentsIndex.allStatuses': ['All statuses', 'সব স্ট্যাটাস'],
  'warehouseConsignmentsConsignmentsIndex.anyRoute': ['Any route', 'যেকোনো রুট'],
  'warehouseConsignmentsConsignmentsIndex.allClients': ['All clients', 'সব ক্লায়েন্ট'],
  'warehouseConsignmentsConsignmentsIndex.consignment': ['Consignment', 'কনসাইনমেন্ট'],
  'warehouseConsignmentsConsignmentsIndex.client': ['Client', 'ক্লায়েন্ট'],
  'warehouseConsignmentsConsignmentsIndex.route': ['Route', 'রুট'],
  'warehouseConsignmentsConsignmentsIndex.status': ['Status', 'স্ট্যাটাস'],
  'warehouseConsignmentsConsignmentsIndex.legs': ['Legs', 'লেগ'],
  'warehouseConsignmentsConsignmentsIndex.announced': ['Announced', 'ঘোষিত'],
  'warehouseConsignmentsConsignmentsIndex.couldNotLoadConsignments': [
    'Could not load consignments.',
    'কনসাইনমেন্ট লোড করা যায়নি।',
  ],
  'warehouseConsignmentsConsignmentsIndex.noConsignments': [
    'No consignments',
    'কোনো কনসাইনমেন্ট নেই',
  ],
  'warehouseConsignmentsConsignmentsIndex.clientsAnnounceTheseFromTheir': [
    'Clients announce these from their own dashboard before the stock travels.',
    'মালপত্র পাঠানোর আগে ক্লায়েন্টরা নিজেদের ড্যাশবোর্ড থেকে এগুলো ঘোষণা করেন।',
  ],
  'warehouseHandoverHandoverBench.scanningIsStopped': ['Scanning is stopped', 'স্ক্যান বন্ধ আছে'],
  'warehouseHandoverHandoverBench.systemIssues': ['system issues', 'সিস্টেম সমস্যা'],
  'warehouseHandoverHandoverBench.scanTheShippingLabel': [
    'Scan the shipping label',
    'শিপিং লেবেল স্ক্যান করুন',
  ],
  'warehouseHandoverHandoverBench.closedOutAutomaticallyAsEach': [
    '— closed out automatically as each van finishes loading.',
    '— প্রতিটি ভ্যান লোড শেষ হলে স্বয়ংক্রিয়ভাবে বন্ধ হয়।',
  ],
  'warehouseHandoverHandoverBench.manifestHistory': ['Manifest history', 'ম্যানিফেস্টের ইতিহাস'],
  'warehouseHandoverHandoverBench.pickups': ['Pickups', 'পিকআপ'],
  'warehouseHandoverHandoverBench.thisSession': ['This session', 'এই সেশন'],
  'warehouseHandoverHandoverBench.newestFirst': ['Newest first', 'নতুনটি আগে'],
  'warehouseHandoverHandoverBench.manifestClosed': ['manifest closed', 'ম্যানিফেস্ট বন্ধ হয়েছে'],
  'warehouseHandoverHandoverBench.understood': ['Understood', 'বুঝেছি'],
  'warehouseHandoverHandoverBench.itHasNotBeenRecorded': [
    'It has NOT been recorded. Put it aside rather than loading it.',
    'এটি রেকর্ড হয়নি। লোড না করে আলাদা করে রাখুন।',
  ],
  'warehouseHandoverHandoverBench.turnThisRequirementOnOr': [
    'Turn this requirement on or off in Settings → ops.handover_scan_required.',
    'এই শর্ত চালু বা বন্ধ করুন Settings → ops.handover_scan_required-এ।',
  ],
  'warehouseHandoverHandoverBench.warehouse': ['Warehouse', 'ওয়্যারহাউস'],
  'warehouseHandoverHandoverBench.handover': ['Handover', 'হ্যান্ডওভার'],
  'warehouseHandoverHandoverBench.scanEveryParcelAsIt': [
    'Scan every parcel as it goes onto the van. The scan is the handover: the parcel is dispatched the moment it is read, and the manifest closes itself once its last parcel goes.',
    'প্রতিটি পার্সেল ভ্যানে ওঠার সময় স্ক্যান করুন। স্ক্যানই হ্যান্ডওভার: পার্সেল পড়ার মুহূর্তেই ডিসপ্যাচ হয়ে যায়, আর শেষ পার্সেলটি গেলে ম্যানিফেস্ট নিজে থেকেই বন্ধ হয়।',
  ],
  'warehouseHandoverHandoverBench.nothingScannedYet': [
    'Nothing scanned yet.',
    'এখনও কিছু স্ক্যান হয়নি।',
  ],
  'warehouseHandoverHandoverBench.scannedInThisSession': [
    '{length} scanned in this session.',
    'এই সেশনে {length}টি স্ক্যান হয়েছে।',
  ],
  'warehouseHandoverHandoverBench.alreadyGone': ['already gone', 'ইতিমধ্যে চলে গেছে'],
  'warehouseHandoverHandoverBench.thatParcelWasRefused': [
    'That parcel was refused',
    'ওই পার্সেলটি প্রত্যাখ্যান করা হয়েছে',
  ],
  'warehouseHandoverHandoverQueue.oldestFirst': ['{value}oldest first', '{value}পুরোনোটি আগে'],
  'warehouseHandoverHandoverQueue.loadingWhatIsWaiting': [
    'Loading what is waiting',
    'অপেক্ষায় থাকা পার্সেল লোড হচ্ছে',
  ],
  'warehouseHandoverHandoverQueue.couldNotLoadWhatIs': [
    'Could not load what is waiting.',
    'অপেক্ষায় থাকা পার্সেল লোড করা যায়নি।',
  ],
  'warehouseHandoverHandoverQueue.nothingWaitingForAVan': [
    'Nothing waiting for a van',
    'ভ্যানের অপেক্ষায় কিছু নেই',
  ],
  'warehouseHandoverHandoverQueue.parcelsAppearHereOnceThey': [
    'Parcels appear here once they are packed. Scan a label above when a driver arrives.',
    'প্যাক হলে পার্সেল এখানে আসে। ড্রাইভার এলে ওপরে একটি লেবেল স্ক্যান করুন।',
  ],
  'warehouseHandoverHandoverQueue.notScanned': ['not scanned', 'স্ক্যান হয়নি'],
  'warehouseManifestsManifestDetailView.shipment': ['Shipment', 'শিপমেন্ট'],
  'warehouseManifestsManifestDetailView.status': ['Status', 'স্ট্যাটাস'],
  'warehouseManifestsManifestDetailView.order': ['Order', 'অর্ডার'],
  'warehouseManifestsManifestDetailView.packed': ['Packed', 'প্যাক হয়েছে'],
  'warehouseManifestsManifestDetailView.viewOrder': ['view order', 'অর্ডার দেখুন'],
  'warehouseManifestsManifestDetailView.actionFailed': ['Action failed', 'অ্যাকশন ব্যর্থ হয়েছে'],
  'warehouseManifestsManifestDetailView.loadingManifest': [
    'Loading manifest…',
    'ম্যানিফেস্ট লোড হচ্ছে…',
  ],
  'warehouseManifestsManifestDetailView.failedToLoad': ['Failed to load.', 'লোড করা যায়নি।'],
  'warehouseManifestsManifestDetailView.manifestNotFound': [
    'Manifest not found',
    'ম্যানিফেস্ট পাওয়া যায়নি',
  ],
  'warehouseManifestsManifestDetailView.theManifestMayHaveBeen': [
    'The manifest may have been deleted or the link is wrong.',
    'ম্যানিফেস্টটি মুছে ফেলা হয়ে থাকতে পারে বা লিংকটি ভুল।',
  ],
  'warehouseManifestsManifestDetailView.closedShipmentSQueuedFor': [
    'Closed {manifestNumber} — {transitionedCount} shipment(s) queued for AWB.',
    '{manifestNumber} বন্ধ হয়েছে — {transitionedCount}টি শিপমেন্ট AWB-এর জন্য সারিতে।',
  ],
  'warehouseManifestsManifestDetailView.dispatchedShipmentSHandedOff': [
    'Dispatched {manifestNumber} — {dispatchedShipmentIdsLength} shipment(s) handed off.',
    '{manifestNumber} ডিসপ্যাচ হয়েছে — {dispatchedShipmentIdsLength}টি শিপমেন্ট হস্তান্তর হয়েছে।',
  ],
  'warehouseManifestsManifestDetailView.warehouse': ['Warehouse', 'ওয়্যারহাউস'],
  'warehouseManifestsManifestDetailView.manifests': ['Manifests', 'ম্যানিফেস্ট'],
  'warehouseManifestsManifestDetailView.manifest': [
    'Manifest {manifestNumber}',
    'ম্যানিফেস্ট {manifestNumber}',
  ],
  'warehouseManifestsManifestDetailView.shipmentS': [
    '{courierCode} · {status} · {shipmentCount} shipment(s)',
    '{courierCode} · {status} · {shipmentCount}টি শিপমেন্ট',
  ],
  'warehouseManifestsManifestDetailView.closeManifest': ['Close manifest', 'ম্যানিফেস্ট বন্ধ করুন'],
  'warehouseManifestsManifestDetailView.closing': ['Closing…', 'বন্ধ হচ্ছে…'],
  'warehouseManifestsManifestDetailView.confirmHandoff': [
    'Confirm handoff',
    'হস্তান্তর নিশ্চিত করুন',
  ],
  'warehouseManifestsManifestDetailView.confirming': ['Confirming…', 'নিশ্চিত হচ্ছে…'],
  'warehouseManifestsManifestDetailView.created': ['Created', 'তৈরি'],
  'warehouseManifestsManifestDetailView.closed': ['Closed', 'বন্ধ'],
  'warehouseManifestsManifestDetailView.courier': ['Courier', 'কুরিয়ার'],
  'warehouseManifestsManifestDetailView.shipments': ['Shipments', 'শিপমেন্ট'],
  'warehouseManifestsManifestDetailView.noShipmentsAttached': [
    'No shipments attached',
    'কোনো শিপমেন্ট যুক্ত নেই',
  ],
  'warehouseManifestsManifestDetailView.draftManifestsAreAutoPopulated': [
    'DRAFT manifests are auto-populated as packers complete shipments for this courier + warehouse.',
    'এই কুরিয়ার ও ওয়্যারহাউসের জন্য প্যাকাররা শিপমেন্ট সম্পন্ন করলে DRAFT ম্যানিফেস্ট স্বয়ংক্রিয়ভাবে ভরে ওঠে।',
  ],
  'warehouseManifestsManifestDetailView.closeManifest2': [
    'Close manifest {manifestNumber}?',
    'ম্যানিফেস্ট {manifestNumber} বন্ধ করবেন?',
  ],
  'warehouseManifestsManifestDetailView.shipmentS2': [
    '{manifestNumber} · {shipmentCount} shipment(s)',
    '{manifestNumber} · {shipmentCount}টি শিপমেন্ট',
  ],
  'warehouseManifestsManifestDetailView.thisTransitionsTheManifestTo': [
    'This transitions the manifest to CLOSED and queues AWB generation for every attached shipment. Cannot be undone.',
    'এটি ম্যানিফেস্টকে CLOSED করে এবং যুক্ত প্রতিটি শিপমেন্টের AWB তৈরির সারিতে দেয়। ফেরানো যায় না।',
  ],
  'warehouseManifestsManifestDetailView.confirmHandoffFor': [
    'Confirm handoff for {manifestNumber}?',
    '{manifestNumber}-এর হস্তান্তর নিশ্চিত করবেন?',
  ],
  'warehouseManifestsManifestDetailView.thisMarksEveryAwbReady': [
    'This marks every AWB-ready shipment DISPATCHED, stamps the manifest DISPATCHED, and decrements warehouse stock (CUR-3). Run only after the courier driver has accepted the consolidated handoff.',
    'এটি AWB-প্রস্তুত প্রতিটি শিপমেন্টকে DISPATCHED করে, ম্যানিফেস্টকে DISPATCHED চিহ্নিত করে এবং ওয়্যারহাউসের স্টক কমায় (CUR-3)। কুরিয়ারের ড্রাইভার একত্রিত হস্তান্তর গ্রহণ করার পরই চালান।',
  ],
  'warehouseManifestsManifestsIndex.allStatuses': ['All statuses', 'সব স্ট্যাটাস'],
  'warehouseManifestsManifestsIndex.manifest': ['Manifest', 'ম্যানিফেস্ট'],
  'warehouseManifestsManifestsIndex.status': ['Status', 'স্ট্যাটাস'],
  'warehouseManifestsManifestsIndex.courier': ['Courier', 'কুরিয়ার'],
  'warehouseManifestsManifestsIndex.shipments': ['Shipments', 'শিপমেন্ট'],
  'warehouseManifestsManifestsIndex.created': ['Created', 'তৈরি'],
  'warehouseManifestsManifestsIndex.closed': ['Closed', 'বন্ধ'],
  'warehouseManifestsManifestsIndex.loadingManifests': [
    'Loading manifests…',
    'ম্যানিফেস্ট লোড হচ্ছে…',
  ],
  'warehouseManifestsManifestsIndex.failedToLoadManifests': [
    'Failed to load manifests.',
    'ম্যানিফেস্ট লোড করা যায়নি।',
  ],
  'warehouseManifestsManifestsIndex.noManifestsYet': [
    'No manifests yet',
    'এখনও কোনো ম্যানিফেস্ট নেই',
  ],
  'warehouseManifestsManifestsIndex.aDraftManifestIsAuto': [
    'A DRAFT manifest is auto-created when the first shipment is packed for a (courier, warehouse) pair.',
    'একটি (কুরিয়ার, ওয়্যারহাউস) জোড়ার জন্য প্রথম শিপমেন্ট প্যাক হলে একটি DRAFT ম্যানিফেস্ট স্বয়ংক্রিয়ভাবে তৈরি হয়।',
  ],
  'warehouseManifestsMoveShipmentPanel.moveAShipmentToAnother': [
    'Move a shipment to another manifest',
    'একটি শিপমেন্ট অন্য ম্যানিফেস্টে সরান',
  ],
  'warehouseManifestsMoveShipmentPanel.cancel': ['Cancel', 'বাতিল'],
  'warehouseManifestsMoveShipmentPanel.theParcelLeavesThisManifest': [
    'The parcel leaves this manifest and joins the one you pick. Do it before either is closed — a closed manifest has already been sealed and its AWBs queued, and the driver signs for what is on the sheet.',
    'পার্সেলটি এই ম্যানিফেস্ট ছেড়ে আপনার বাছা ম্যানিফেস্টে যোগ দেয়। দুটির কোনোটি বন্ধ হওয়ার আগেই করুন — বন্ধ ম্যানিফেস্ট ইতিমধ্যে সিল করা এবং এর AWB সারিতে দেওয়া, আর ড্রাইভার শিটে যা আছে তার জন্যই সই করেন।',
  ],
  'warehouseManifestsMoveShipmentPanel.selectAShipment': [
    'Select a shipment…',
    'একটি শিপমেন্ট বেছে নিন…',
  ],
  'warehouseManifestsMoveShipmentPanel.loadingManifests': [
    'Loading manifests…',
    'ম্যানিফেস্ট লোড হচ্ছে…',
  ],
  'warehouseManifestsMoveShipmentPanel.targetManifest': ['Target manifest', 'গন্তব্য ম্যানিফেস্ট'],
  'warehouseManifestsMoveShipmentPanel.noOtherDraftManifestFor': [
    'No other DRAFT manifest for {courierCode} at this warehouse. A second one appears once another manifest is open for the same courier and building — until then there is nowhere to move this parcel.',
    'এই ওয়্যারহাউসে {courierCode}-এর জন্য আর কোনো DRAFT ম্যানিফেস্ট নেই। একই কুরিয়ার ও বিল্ডিংয়ের জন্য আরেকটি ম্যানিফেস্ট খোলা হলে একটি দ্বিতীয় ম্যানিফেস্ট দেখা যাবে — ততক্ষণ এই পার্সেল সরানোর জায়গা নেই।',
  ],
  'warehouseManifestsMoveShipmentPanel.selectAManifest': [
    'Select a manifest…',
    'একটি ম্যানিফেস্ট বেছে নিন…',
  ],
  'warehouseManifestsMoveShipmentPanel.shipmentS': [
    '{manifestNumber} · {shipmentCount} shipment(s)',
    '{manifestNumber} · {shipmentCount}টি শিপমেন্ট',
  ],
  'warehouseManifestsMoveShipmentPanel.moveAShipmentOff': [
    'Move a shipment off {manifestNumber}',
    '{manifestNumber} থেকে একটি শিপমেন্ট সরান',
  ],
  'warehouseManifestsMoveShipmentPanel.onlyPossibleWhileBothManifests': [
    'Only possible while both manifests are still DRAFT.',
    'শুধু তখনই সম্ভব যখন দুটি ম্যানিফেস্টই DRAFT থাকে।',
  ],
  'warehouseManifestsMoveShipmentPanel.moveShipment': ['Move shipment', 'শিপমেন্ট সরান'],
  'warehouseManifestsMoveShipmentPanel.moving': ['Moving…', 'সরানো হচ্ছে…'],
  'warehouseManifestsMoveShipmentPanel.shipment': ['Shipment', 'শিপমেন্ট'],
  'warehouseManifestsMoveShipmentPanel.parcelsCurrentlyAttachedToThis': [
    'Parcels currently attached to this manifest.',
    'এই ম্যানিফেস্টে বর্তমানে যুক্ত পার্সেল।',
  ],
  'warehouseManifestsMoveShipmentPanel.couldNotLoadManifests': [
    'Could not load manifests.',
    'ম্যানিফেস্ট লোড করা যায়নি।',
  ],
  'warehouseManifestsMoveShipmentPanel.draftManifestsForTheSame': [
    'DRAFT manifests for the same courier and warehouse. The server refuses anything else.',
    'একই কুরিয়ার ও ওয়্যারহাউসের DRAFT ম্যানিফেস্ট। এর বাইরে সার্ভার কিছুই গ্রহণ করে না।',
  ],
  'warehousePackPackQueueList.oldestFirstScanALabel': [
    'Oldest first. Scan a label below to start on it.',
    'পুরোনোটি আগে। শুরু করতে নিচে একটি লেবেল স্ক্যান করুন।',
  ],
  'warehousePackPackQueueList.loadingThePackQueue': [
    'Loading the pack queue',
    'প্যাক কিউ লোড হচ্ছে',
  ],
  'warehousePackPackQueueList.couldNotLoadThePack': [
    'Could not load the pack queue.',
    'প্যাক কিউ লোড করা যায়নি।',
  ],
  'warehousePackPackQueueList.nothingWaitingToBePacked': [
    'Nothing waiting to be packed',
    'প্যাক হওয়ার অপেক্ষায় কিছু নেই',
  ],
  'warehousePackPackQueueList.parcelsAppearHereOnceThey': [
    'Parcels appear here once they have been picked. Scan a shipping label to open a box.',
    'পিক হলে পার্সেল এখানে আসে। বাক্স খুলতে একটি শিপিং লেবেল স্ক্যান করুন।',
  ],
  'warehousePackPackQueueList.parcelHas': ['parcel has', 'পার্সেল আছে'],
  'warehousePackPackQueueList.parcelsHave': ['parcels have', 'পার্সেল আছে'],
  'warehousePackPackQueueList.labelPrinted': ['Label printed', 'লেবেল ছাপা হয়েছে'],
  // PACK-4 (2026-11-10): what ANOTHER bench is holding. The list exists so
  // a parcel that left the waiting queue is explained rather than just
  // gone — nobody goes hunting for a carton somebody else already has.
  'warehousePackPackQueueList.onAnotherBench': [
    'On another bench ({span})',
    'অন্য বেঞ্চে ({span})',
    'दूसरी बेंच पर ({span})',
  ],
  'warehousePackPackQueueList.theseComeBackOnTheir': [
    'These come back on their own if nobody packs them by the time shown.',
    'দেখানো সময়ের মধ্যে কেউ প্যাক না করলে এগুলো নিজেই ফিরে আসবে।',
    'दिखाए गए समय तक कोई पैक न करे तो ये अपने आप लौट आएंगे।',
  ],
  'warehousePackPackQueueList.anotherBench': ['another bench', 'অন্য একটি বেঞ্চ', 'दूसरी बेंच'],
  'warehousePackPackQueueList.boxOpen': ['Box open', 'বাক্স খোলা', 'डिब्बा खुला'],
  'warehousePackPackQueueList.pulled': ['Pulled', 'নেওয়া হয়েছে', 'ले लिया'],
  'warehousePackPackQueueList.noLabel': ['No label', 'লেবেল নেই'],
  'warehousePackPackQueueList.needsALabel': ['Needs a label', 'লেবেল দরকার'],
  'warehousePackPackStation.scanningIsStopped': ['Scanning is stopped', 'স্ক্যান বন্ধ আছে'],
  'warehousePackPackStation.systemIssues': ['system issues', 'সিস্টেম সমস্যা'],
  'warehousePackPackStation.theBoxIsClosedAnd': [
    'The box is closed and its contents matched. This parcel is tracked per unit, so the serials go with it — these are the ones you scanned in. Add any the box did not recognise, then finish.',
    'বাক্স বন্ধ হয়েছে এবং এর ভেতরের জিনিস মিলেছে। এই পার্সেল প্রতি ইউনিটে ট্র্যাক করা হয়, তাই সিরিয়ালগুলো সাথে যায় — এগুলো আপনার স্ক্যান করা সিরিয়াল। বাক্স যেগুলো চিনতে পারেনি সেগুলো যোগ করুন, তারপর শেষ করুন।',
  ],
  'warehousePackPackStation.leaveItForNow': ['Leave it for now', 'এখনকার মতো রেখে দিন'],
  'warehousePackPackStation.leavingItDiscardsThisList': [
    'Leaving it discards this list and changes nothing on the parcel — it stays picked and un-packed, and whoever takes it next scans its label to open a fresh box.',
    'ছেড়ে গেলে এই তালিকা বাদ যায়, পার্সেলে কিছুই বদলায় না — এটি পিক করা ও প্যাক-না-করা অবস্থাতেই থাকে, আর পরে যিনি এটি নেবেন তিনি নতুন বাক্স খুলতে এর লেবেল স্ক্যান করবেন।',
  ],
  'warehousePackPackStation.everythingIsInScanThe': [
    'Everything is in. Scan the label again to close the box.',
    'সব ঠিক আছে। বাক্স বন্ধ করতে লেবেলটি আবার স্ক্যান করুন।',
  ],
  'warehousePackPackStation.cancelThisBox': ['Cancel this box', 'এই বাক্স বাতিল করুন'],
  'warehousePackPackStation.theScansAreDiscardedAnd': [
    'The scans are discarded and the parcel goes back in the queue. Nothing returns to inventory — packing never took it out.',
    'স্ক্যানগুলো বাদ যায় এবং পার্সেল আবার কিউতে ফিরে যায়। ইনভেন্টরিতে কিছু ফেরে না — প্যাকিং কখনো এটি বের করেনি।',
  ],
  'warehousePackPackStation.keepPacking': ['Keep packing', 'প্যাকিং চালিয়ে যান'],
  'warehousePackPackStation.theseProductsHaveNoLabels': [
    'These products have no labels to scan',
    'এই পণ্যগুলোর স্ক্যান করার মতো লেবেল নেই',
  ],
  'warehousePackPackStation.thisPacksTheParcelWithout': [
    'This packs the parcel without checking its contents. It is recorded against your name with the reason below.',
    'এটি ভেতরের জিনিস না মিলিয়েই পার্সেল প্যাক করে। নিচের কারণসহ এটি আপনার নামে রেকর্ড হয়।',
  ],
  'warehousePackPackStation.back': ['Back', 'ফিরে যান'],
  'warehousePackPackStation.iHaveFixedIt': ['I have fixed it', 'আমি ঠিক করেছি'],
  'warehousePackPackStation.nothingWasAddedToThe': [
    'Nothing was added to the box. Put that item aside, find the right one, and carry on.',
    'বাক্সে কিছু যোগ হয়নি। ওই আইটেমটি আলাদা করে রাখুন, সঠিকটি খুঁজে নিন এবং এগিয়ে যান।',
  ],
  'warehousePackPackStation.boxAlreadyOpen': ['Box already open', 'বাক্স ইতিমধ্যে খোলা'],
  'warehousePackPackStation.boxOpen': ['Box open — {awbNumber}', 'বাক্স খোলা — {awbNumber}'],
  'warehousePackPackStation.packedManifest': [
    'Packed — manifest {manifestNumber}',
    'প্যাক হয়েছে — ম্যানিফেস্ট {manifestNumber}',
  ],
  'warehousePackPackStation.packedReadyForPickup': [
    'Packed — ready for pickup',
    'প্যাক হয়েছে — পিকআপের জন্য প্রস্তুত',
  ],
  'warehousePackPackStation.packedWithoutScanningManifest': [
    'Packed without scanning — manifest {manifestNumber}',
    'স্ক্যান না করেই প্যাক হয়েছে — ম্যানিফেস্ট {manifestNumber}',
  ],
  'warehousePackPackStation.packedWithoutScanning': [
    'Packed without scanning',
    'স্ক্যান না করেই প্যাক হয়েছে',
  ],
  'warehousePackPackStation.boxCancelledScanSReleased': [
    'Box cancelled — {releasedScans} scan(s) released, parcel back in the queue',
    'বাক্স বাতিল — {releasedScans}টি স্ক্যান ছাড়া হয়েছে, পার্সেল আবার কিউতে',
  ],
  'warehousePackPackStation.boxCancelledParcelBackIn': [
    'Box cancelled — parcel back in the queue',
    'বাক্স বাতিল — পার্সেল আবার কিউতে',
  ],
  'warehousePackPackStation.scanTheShippingLabelTo': [
    'Scan the shipping label to open a box',
    'বাক্স খুলতে শিপিং লেবেল স্ক্যান করুন',
  ],
  'warehousePackPackStation.scanAProductOrThe': [
    'Scan a product — or the label again to close',
    'একটি পণ্য স্ক্যান করুন — অথবা বন্ধ করতে লেবেলটি আবার',
  ],
  'warehousePackPackStation.shippingLabel': ['Shipping label…', 'শিপিং লেবেল…'],
  'warehousePackPackStation.productBarcodeOrSerial': [
    'Product barcode or serial…',
    'পণ্যের বারকোড বা সিরিয়াল…',
  ],
  'warehousePackPackStation.unitSerialsInThisParcel': [
    'Unit serials in this parcel',
    'এই পার্সেলের ইউনিট সিরিয়াল',
  ],
  'warehousePackPackStation.noTargetCountHereThe': [
    'No target count here — the server checks these against the units picked for this parcel and will say if one is missing or does not belong.',
    'এখানে কোনো লক্ষ্য সংখ্যা নেই — সার্ভার এগুলোকে এই পার্সেলের জন্য পিক করা ইউনিটের সাথে মেলায় এবং কোনোটি না থাকলে বা এর না হলে জানায়।',
  ],
  'warehousePackPackStation.finishing': ['Finishing…', 'শেষ হচ্ছে…'],
  'warehousePackPackStation.finishPack': ['Finish pack', 'প্যাক শেষ করুন'],
  'warehousePackPackStation.whatGoesInThisBox': ['What goes in this box', 'এই বাক্সে কী যাবে'],
  'warehousePackPackStation.reasonForCancelling': ['Reason for cancelling', 'বাতিলের কারণ'],
  'warehousePackPackStation.whyEGDamagedOuter': [
    'Why? e.g. damaged outer carton',
    'কেন? যেমন বাইরের কার্টন ক্ষতিগ্রস্ত',
  ],
  'warehousePackPackStation.cancelling': ['Cancelling…', 'বাতিল হচ্ছে…'],
  'warehousePackPackStation.cancelTheBox': ['Cancel the box', 'বাক্স বাতিল করুন'],
  'warehousePackPackStation.reasonForPackingWithoutScanning': [
    'Reason for packing without scanning',
    'স্ক্যান ছাড়া প্যাকের কারণ',
  ],
  'warehousePackPackStation.whyEGStockReceived': [
    'Why? e.g. stock received before product labelling; counted by hand against the pick list',
    'কেন? যেমন পণ্যে লেবেল লাগানোর আগে স্টক এসেছিল; পিক তালিকার সাথে হাতে গুনে মেলানো হয়েছে',
  ],
  'warehousePackPackStation.packing': ['Packing…', 'প্যাক হচ্ছে…'],
  'warehousePackPackStation.packWithoutScanning': [
    'Pack without scanning',
    'স্ক্যান ছাড়া প্যাক করুন',
  ],
  'warehousePackPackStation.scanTheShippingLabel': [
    'Scan the shipping label',
    'শিপিং লেবেল স্ক্যান করুন',
  ],
  'warehousePackPackStation.scanAProduct': ['Scan a product', 'একটি পণ্য স্ক্যান করুন'],
  'warehousePackPackStation.thatScanWasRefused': [
    'That scan was refused',
    'ওই স্ক্যান প্রত্যাখ্যাত হয়েছে',
  ],
  'warehousePickForceExpire.releaseAStuckPick': ['Release a stuck pick', 'আটকে থাকা পিক ছেড়ে দিন'],
  'warehousePickForceExpire.safeToRunTwiceAnd': [
    'Safe to run twice, and it will not take a shipment away from a picker who has since claimed it — it checks the claim is still the one it expected before releasing.',
    'দুইবার চালালেও নিরাপদ, এবং যে পিকার ইতিমধ্যে এটি নিয়েছেন তার কাছ থেকে শিপমেন্ট কেড়ে নেবে না — ছাড়ার আগে দেখে নেয় যে দাবিটি এখনও সেটিই কি না।',
  ],
  'warehousePickForceExpire.releasedTheShipmentIsBack': [
    'Released — the shipment is back in the pick queue.',
    'ছাড়া হয়েছে — শিপমেন্ট আবার পিক কিউতে।',
  ],
  'warehousePickForceExpire.nothingToReleaseEitherIt': [
    'Nothing to release. Either it was never claimed, it is already finished, or someone has claimed it since.',
    'ছাড়ার কিছু নেই। হয় এটি কখনো দাবি করা হয়নি, নয়তো শেষ হয়ে গেছে, অথবা এরপর কেউ দাবি করেছেন।',
  ],
  'warehousePickForceExpire.stuckPick': ['Stuck pick', 'আটকে থাকা পিক'],
  'warehousePickForceExpire.releaseAClaimAPicker': [
    'Release a claim a picker is holding but not working.',
    'পিকার যে দাবি ধরে রেখেছেন কিন্তু কাজ করছেন না তা ছেড়ে দিন।',
  ],
  'warehousePickForceExpire.releaseAStuckPickClaim': [
    'Release a stuck pick claim',
    'আটকে থাকা পিকের দাবি ছেড়ে দিন',
  ],
  'warehousePickForceExpire.handsTheShipmentBackTo': [
    'Hands the shipment back to the queue so another picker can take it.',
    'শিপমেন্ট কিউতে ফেরত দেয়, যাতে অন্য পিকার এটি নিতে পারেন।',
  ],
  'warehousePickForceExpire.cancel': ['Cancel', 'বাতিল'],
  'warehousePickForceExpire.done': ['Done', 'সম্পন্ন'],
  'warehousePickForceExpire.releasing': ['Releasing…', 'ছাড়া হচ্ছে…'],
  'warehousePickForceExpire.release': ['Release', 'ছেড়ে দিন'],
  'warehousePickForceExpire.shipmentId': ['Shipment id', 'শিপমেন্ট আইডি'],
  'warehousePickForceExpire.fromTheOrderSShipments': [
    "From the order's shipments section.",
    'অর্ডারের শিপমেন্ট বিভাগ থেকে।',
  ],
  'warehousePickPickStation.startedExpires': [
    'Started {value} · expires {value2}',
    'শুরু {value} · মেয়াদ শেষ {value2}',
  ],
  'warehousePickPickStation.inProgress': ['In progress', 'চলমান'],
  'warehousePickPickStation.qty': ['qty {quantity}', 'পরিমাণ {quantity}'],
  'warehousePickPickStation.perUnitTracked': ['Per-unit tracked', 'প্রতি ইউনিটে ট্র্যাক করা'],
  'warehousePickPickStation.recorded': ['Recorded', 'রেকর্ড হয়েছে'],
  'warehousePickPickStation.pickStartedAllocations': [
    'Pick started: {allocationsLength} allocations.',
    'পিক শুরু হয়েছে: {allocationsLength}টি বরাদ্দ।',
  ],
  'warehousePickPickStation.binAndBatchAreBoth': [
    'Bin and batch are both required for each line.',
    'প্রতিটি লাইনে বিন ও ব্যাচ দুটোই লাগে।',
  ],
  'warehousePickPickStation.lineRecordedUnitSScanned': [
    'Line recorded — {length} unit(s) scanned.',
    'লাইন রেকর্ড হয়েছে — {length}টি ইউনিট স্ক্যান হয়েছে।',
  ],
  'warehousePickPickStation.lineRecorded': ['Line recorded.', 'লাইন রেকর্ড হয়েছে।'],
  'warehousePickPickStation.pickedShipmentIsInThe': [
    'Picked — shipment {shipmentNumber} is in the pack queue.',
    'পিক হয়েছে — শিপমেন্ট {shipmentNumber} প্যাক কিউতে।',
  ],
  'warehousePickPickStation.pulling': ['Pulling…', 'টানা হচ্ছে…'],
  'warehousePickPickStation.pullNextAfterComplete': [
    'Pull next (after complete)',
    'পরেরটি টানুন (সম্পন্ন হওয়ার পর)',
  ],
  'warehousePickPickStation.pullNext': ['Pull next', 'পরেরটি টানুন'],
  'warehousePickPickStation.starting': ['Starting…', 'শুরু হচ্ছে…'],
  'warehousePickPickStation.startPick': ['Start pick', 'পিক শুরু করুন'],
  'warehousePickPickStation.noPickInProgress': ['No pick in progress', 'কোনো পিক চলছে না'],
  'warehousePickPickStation.clickPullNextToClaim': [
    'Click Pull next to claim the next confirmed parcel from the queue.',
    'কিউ থেকে পরের নিশ্চিত পার্সেলটি নিতে ‘পরেরটি টানুন’ চাপুন।',
  ],
  'warehousePickPickStation.scanUnitSerialSFor': [
    'Scan {quantity} unit serial(s) for {skuCode}',
    '{skuCode}-এর জন্য {quantity}টি ইউনিট সিরিয়াল স্ক্যান করুন',
  ],
  'warehousePickPickStation.thisSkuIsTrackedPer': [
    'This SKU is tracked per unit — the serial on each item, not the SKU barcode.',
    'এই SKU প্রতি ইউনিটে ট্র্যাক করা হয় — প্রতিটি আইটেমের সিরিয়াল, SKU বারকোড নয়।',
  ],
  'warehousePickPickStation.bin': ['Bin', 'বিন'],
  'warehousePickPickStation.batch': ['Batch', 'ব্যাচ'],
  'warehousePickPickStation.saving': ['Saving…', 'সংরক্ষণ হচ্ছে…'],
  'warehousePickPickStation.record': ['Record', 'রেকর্ড করুন'],
  'warehousePickPickStation.completing': ['Completing…', 'সম্পন্ন হচ্ছে…'],
  'warehousePickPickStation.completePick': ['Complete pick', 'পিক সম্পন্ন করুন'],
  'warehousePickupsCourierParcels.title': [
    'Shiprocket parcels waiting for the courier',
    'কুরিয়ারের অপেক্ষায় থাকা Shiprocket পার্সেল',
  ],
  'warehousePickupsCourierParcels.subtitle': [
    'Live from Shiprocket. Checked every hour 8:20 AM–8:20 PM, and at 12:40 PM to re-ask before the 1 PM pickup cutoff.',
    'Shiprocket থেকে সরাসরি। প্রতি ঘণ্টায় সকাল 8:20 থেকে রাত 8:20 পর্যন্ত চেক হয়, আর দুপুর 1টার পিকআপ কাটঅফের আগে 12:40-এ আবার অনুরোধ করা হয়।',
  ],
  'warehousePickupsCourierParcels.refresh': ['Refresh', 'রিফ্রেশ'],
  'warehousePickupsCourierParcels.reading': ['Reading…', 'পড়া হচ্ছে…'],
  'warehousePickupsCourierParcels.checkAndReAsk': [
    'Check & re-ask now',
    'এখনই চেক করে আবার অনুরোধ করুন',
  ],
  'warehousePickupsCourierParcels.checkQueued': [
    'Check started. Refresh in a minute to see the result.',
    'চেক শুরু হয়েছে। এক মিনিট পরে রিফ্রেশ করে ফল দেখুন।',
  ],
  'warehousePickupsCourierParcels.nothingWaiting': [
    'Nothing waiting — every Shiprocket parcel has been collected.',
    'কিছু অপেক্ষায় নেই — সব Shiprocket পার্সেল সংগ্রহ হয়ে গেছে।',
  ],
  'warehousePickupsCourierParcels.filter': ['Show', 'দেখান'],
  'warehousePickupsCourierParcels.needAction': ['Need action ({n})', 'কাজ দরকার ({n})'],
  'warehousePickupsCourierParcels.all': ['All ({n})', 'সব ({n})'],
  'warehousePickupsCourierParcels.tally': [
    '{rebook} to rebook · {stale} stuck out for pickup · {notBooked} no pickup booked · {booked} pickup booked',
    '{rebook}টি আবার বুক করতে হবে · {stale}টি পিকআপের জন্য বেরিয়ে আটকে · {notBooked}টির পিকআপ বুক হয়নি · {booked}টির পিকআপ বুক হয়েছে',
  ],
  'warehousePickupsCourierParcels.walletLow': [
    'Low — top up the wallet. Bookings fail at zero (warn below {warn}).',
    'কম — ওয়ালেট রিচার্জ করুন। শূন্যে বুকিং ব্যর্থ হয় ({warn}-এর নিচে সতর্কতা)।',
  ],
  'warehousePickupsCourierParcels.walletSpend': ['About {daily} a day', 'দিনে প্রায় {daily}'],
  'warehousePickupsCourierParcels.clientRef': ['Client ref: {ref}', 'ক্লায়েন্ট রেফ: {ref}'],
  'warehousePickupsCourierParcels.statusUnreadable': ['Status unreadable', 'স্ট্যাটাস পড়া যায়নি'],
  'warehousePickupsCourierParcels.awb': ['AWB', 'AWB'],
  'warehousePickupsCourierParcels.cod': ['COD', 'COD'],
  'warehousePickupsCourierParcels.prepaid': ['Prepaid', 'প্রিপেইড'],
  'warehousePickupsCourierParcels.awbAge': ['AWB issued', 'AWB ইস্যু'],
  'warehousePickupsCourierParcels.daysAgo': ['{days} days ago', '{days} দিন আগে'],
  'warehousePickupsCourierParcels.ours': ['With us', 'আমাদের কাছে'],
  'warehousePickupsCourierParcels.handedOverOurSide': [
    'Scanned out at our dock',
    'আমাদের ডকে স্ক্যান করে দেওয়া',
  ],
  'warehousePickupsCourierParcels.atWarehouse': ['At {warehouse}', '{warehouse}-এ'],
  'warehousePickupsCourierParcels.whyRebook': [
    'Shiprocket cancelled this pickup or it failed. Nobody is coming — rebook it.',
    'Shiprocket এই পিকআপ বাতিল করেছে বা ব্যর্থ হয়েছে। কেউ আসবে না — আবার বুক করুন।',
  ],
  'warehousePickupsCourierParcels.whyStale': [
    '"Out for pickup" for {days} days and never collected. Rebook it, or chase Shiprocket.',
    '{days} দিন ধরে "পিকআপের জন্য বেরিয়েছে", কিন্তু সংগ্রহ হয়নি। আবার বুক করুন বা Shiprocket-কে তাগাদা দিন।',
  ],
  'warehousePickupsCourierParcels.whyNotBooked': [
    'No pickup booked for over a day. The next check will ask for one if auto-pickup is on.',
    'এক দিনের বেশি পিকআপ বুক হয়নি। অটো-পিকআপ চালু থাকলে পরের চেকে অনুরোধ করা হবে।',
  ],
  'warehousePickupsCourierParcels.rebook': ['Rebook', 'আবার বুক করুন'],
  'warehousePickupsCourierParcels.rebookTitle': ['Rebook {order}', '{order} আবার বুক করুন'],
  'warehousePickupsCourierParcels.rebookWhat': [
    'Cancels AWB {awb} at Shiprocket, books a new AWB with the right COD, and books its pickup. Stick the new label on the box.',
    'Shiprocket-এ AWB {awb} বাতিল করে, সঠিক COD দিয়ে নতুন AWB বুক করে এবং পিকআপ বুক করে। বাক্সে নতুন লেবেল লাগান।',
  ],
  'warehousePickupsCourierParcels.shiprocketNow': ['Shiprocket says now', 'Shiprocket এখন বলছে'],
  'warehousePickupsCourierParcels.codToCollect': ['COD to collect', 'আদায়যোগ্য COD'],
  'warehousePickupsCourierParcels.pickCarrier': [
    'Courier for the new booking',
    'নতুন বুকিংয়ের কুরিয়ার',
  ],
  'warehousePickupsCourierParcels.days': ['{days} days', '{days} দিন'],
  'warehousePickupsCourierParcels.noQuote': [
    'No carrier quote right now — Shiprocket will choose the courier.',
    'এখন কোনো কুরিয়ার কোট নেই — Shiprocket কুরিয়ার বেছে নেবে।',
  ],
  'warehousePickupsCourierParcels.cancel': ['Cancel', 'বাতিল'],
  'warehousePickupsCourierParcels.close': ['Close', 'বন্ধ করুন'],
  'warehousePickupsCourierParcels.cancelAndRebook': ['Cancel & rebook', 'বাতিল করে আবার বুক করুন'],
  'warehousePickupsCourierParcels.tryAgain': ['Try again', 'আবার চেষ্টা করুন'],
  'warehousePickupsCourierParcels.rebooking': ['Rebooking…', 'আবার বুক হচ্ছে…'],
  'warehousePickupsCourierParcels.rebooked': [
    'Rebooked — new AWB {awb}',
    'আবার বুক হয়েছে — নতুন AWB {awb}',
  ],
  'warehousePickupsCourierParcels.newAwb': ['New AWB {awb}', 'নতুন AWB {awb}'],
  'warehousePickupsCourierParcels.pickupBooked': [
    'Pickup booked with Shiprocket.',
    'Shiprocket-এ পিকআপ বুক হয়েছে।',
  ],
  'warehousePickupsCourierParcels.pickupNotBooked': [
    'Pickup not booked yet ({why}) — the hourly check will ask again.',
    'পিকআপ এখনও বুক হয়নি ({why}) — ঘণ্টাভিত্তিক চেক আবার অনুরোধ করবে।',
  ],
  'warehousePickupsCourierParcels.stickNewLabel': [
    'Print the new label and stick it over the old one. The old AWB is cancelled.',
    'নতুন লেবেল প্রিন্ট করে পুরনোটার ওপর লাগান। পুরনো AWB বাতিল।',
  ],
  'warehousePickupsCourierParcels.bookingNotFinished': [
    'The old AWB is cancelled but the new booking did not finish: {why}. Fix it and press Try again — nothing is lost.',
    'পুরনো AWB বাতিল হয়েছে কিন্তু নতুন বুকিং শেষ হয়নি: {why}। ঠিক করে আবার চেষ্টা করুন — কিছু হারায়নি।',
  ],
  'warehousePickupsCourierParcels.printNewLabel': ['Print new label', 'নতুন লেবেল প্রিন্ট করুন'],
  'warehousePickupsCourierParcels.preparingLabel': ['Preparing…', 'প্রস্তুত হচ্ছে…'],
  'warehousePickupsCourierParcels.labelNotReady': [
    'The label is not ready yet — try again in a minute.',
    'লেবেল এখনও তৈরি হয়নি — এক মিনিট পরে আবার চেষ্টা করুন।',
  ],
  'warehousePrintingRebooked.title': [
    'Rebooked parcels — print the new label',
    'আবার বুক করা পার্সেল — নতুন লেবেল প্রিন্ট করুন',
  ],
  'warehousePrintingRebooked.why': [
    'These boxes are already packed but got a new AWB (the courier cancelled or never came). Print the new label, confirm, then re-label them at the Pack station.',
    'এই বাক্সগুলো আগেই প্যাক করা, কিন্তু নতুন AWB পেয়েছে (কুরিয়ার বাতিল করেছে বা আসেনি)। নতুন লেবেল প্রিন্ট করুন, নিশ্চিত করুন, তারপর প্যাক স্টেশনে আবার লেবেল লাগান।',
  ],
  'warehousePrintingRebooked.printNew': ['Print new labels', 'নতুন লেবেল প্রিন্ট করুন'],
  'warehousePrintingRebooked.preparing': ['Preparing…', 'প্রস্তুত হচ্ছে…'],
  'warehousePrintingRebooked.confirmPrinted': ['Labels are printed', 'লেবেল প্রিন্ট হয়েছে'],
  'warehousePrintingRebooked.nowRelabel': [
    'Done — now re-label the boxes at the Pack station.',
    'হয়েছে — এখন প্যাক স্টেশনে বাক্সে লেবেল লাগান।',
  ],
  'warehousePrintingRebooked.someFailed': [
    'Some labels could not be made yet — try again in a minute.',
    'কিছু লেবেল এখনও তৈরি হয়নি — এক মিনিট পরে আবার চেষ্টা করুন।',
  ],
  'warehousePackRelabel.title': ['Re-label rebooked boxes', 'আবার বুক করা বাক্সে নতুন লেবেল'],
  'warehousePackRelabel.how': [
    'Find the box, stick the new label over the old one, then scan the NEW label. Do not open or re-pack the box.',
    'বাক্সটি খুঁজুন, পুরনো লেবেলের ওপর নতুন লেবেল লাগান, তারপর নতুন লেবেল স্ক্যান করুন। বাক্স খুলবেন না বা আবার প্যাক করবেন না।',
  ],
  'warehousePackRelabel.scanNew': ['Scan the NEW label', 'নতুন লেবেল স্ক্যান করুন'],
  'warehousePackRelabel.confirm': ['Confirm', 'নিশ্চিত করুন'],
  'warehousePackRelabel.done': [
    '{order} re-labelled — it goes to Handover.',
    '{order}-এ নতুন লেবেল লাগানো হয়েছে — এটি হ্যান্ডওভারে যাবে।',
  ],
  'warehousePackRelabel.newOld': [
    'new {next} (covers old {old})',
    'নতুন {next} (পুরনো {old}-এর ওপর)',
  ],
  'warehousePickupsCourierParcels.sentBackToFloor': [
    'It is now back on the floor: Printing (new label) → Pack station (re-label) → Handover.',
    'এটি আবার কাজের ধারায়: প্রিন্টিং (নতুন লেবেল) → প্যাক স্টেশন (নতুন লেবেল লাগানো) → হ্যান্ডওভার।',
  ],
  'warehousePickupsPickupsIndex.requestAPickup': ['Request a pickup', 'পিকআপের অনুরোধ করুন'],
  'warehousePickupsPickupsIndex.date': ['Date', 'তারিখ'],
  'warehousePickupsPickupsIndex.warehouse': ['Warehouse', 'ওয়্যারহাউস'],
  'warehousePickupsPickupsIndex.time': ['Time', 'সময়'],
  'warehousePickupsPickupsIndex.parcels': ['Parcels', 'পার্সেল'],
  'warehousePickupsPickupsIndex.status': ['Status', 'স্ট্যাটাস'],
  'warehousePickupsPickupsIndex.actions': ['Actions', 'অ্যাকশন'],
  'warehousePickupsPickupsIndex.theCourierAcceptsOnlyOne': [
    'The courier accepts only one open request per location per day. A failed attempt keeps the day claimed on purpose — when a call fails we cannot tell whether they registered it, and assuming they did not is how two vans arrive. Free it only after checking their panel.',
    'কুরিয়ার প্রতিদিন প্রতিটি লোকেশনের জন্য শুধু একটি খোলা অনুরোধ গ্রহণ করে। ব্যর্থ চেষ্টায় দিনটি ইচ্ছা করেই দাবি করা অবস্থায় থাকে — কল ব্যর্থ হলে তারা অনুরোধটি নথিভুক্ত করেছে কি না আমরা জানতে পারি না, আর ধরে নেওয়া যে করেনি, এভাবেই দুটি ভ্যান এসে হাজির হয়। তাদের প্যানেল দেখে নেওয়ার পরই কেবল এটি মুক্ত করুন।',
  ],
  'warehousePickupsPickupsIndex.as': ['as “{pickupLocationName}”', '“{pickupLocationName}” হিসেবে'],
  'warehousePickupsPickupsIndex.collected': ['Collected', 'সংগ্রহ করা হয়েছে'],
  'warehousePickupsPickupsIndex.callOff': ['Call off', 'বাতিল করুন'],
  'warehousePickupsPickupsIndex.freeTheDay': ['Free the day', 'দিনটি মুক্ত করুন'],
  'warehousePickupsPickupsIndex.cancel': ['Cancel', 'বাতিল'],
  'warehousePickupsPickupsIndex.thisAttemptFailedWithoutThe': [
    'This attempt failed without the courier returning an id, so it probably never registered — but “probably” is why this is a deliberate act and audited.',
    'কুরিয়ার কোনো আইডি ফেরত না দিয়েই এই চেষ্টা ব্যর্থ হয়েছে, তাই সম্ভবত এটি কখনো নথিভুক্ত হয়নি — কিন্তু ‘সম্ভবত’ বলেই এটি একটি ইচ্ছাকৃত পদক্ষেপ এবং অডিট করা হয়।',
  ],
  'warehousePickupsPickupsIndex.delhivery': ['Delhivery', 'Delhivery'],
  'warehousePickupsPickupsIndex.shiprocket': ['Shiprocket', 'Shiprocket'],
  'warehousePickupsPickupsIndex.chooseAWarehouse': [
    'Choose a warehouse…',
    'একটি ওয়্যারহাউস বেছে নিন…',
  ],
  'warehousePickupsPickupsIndex.pickups': ['Pickups', 'পিকআপ'],
  'warehousePickupsPickupsIndex.oneRequestPerWarehousePer': [
    'One request per warehouse per day covers the whole handover — not one per parcel. Raise it when the parcels are packed and ready to hand over.',
    'প্রতিদিন প্রতিটি ওয়্যারহাউসের জন্য একটি অনুরোধ পুরো হস্তান্তরকে কভার করে — প্রতি পার্সেলে একটি নয়। পার্সেল প্যাক হয়ে হস্তান্তরের জন্য প্রস্তুত হলে এটি করুন।',
  ],
  'warehousePickupsPickupsIndex.noPickupsRequested': [
    'No pickups requested',
    'কোনো পিকআপের অনুরোধ নেই',
  ],
  'warehousePickupsPickupsIndex.onceTheDaySParcels': [
    "Once the day's parcels are packed, raise one request for the warehouse and the courier sends a van.",
    'দিনের পার্সেল প্যাক হয়ে গেলে ওয়্যারহাউসের জন্য একটি অনুরোধ করুন, তখন কুরিয়ার একটি ভ্যান পাঠায়।',
  ],
  'warehousePickupsPickupsIndex.markedCollected': [
    'Marked collected.',
    'সংগ্রহ করা হয়েছে বলে চিহ্নিত।',
  ],
  'warehousePickupsPickupsIndex.calledOff': ['Called off.', 'বাতিল করা হয়েছে।'],
  'warehousePickupsPickupsIndex.dayFreedANewRequest': [
    'Day freed. A new request can be raised for it.',
    'দিনটি মুক্ত হয়েছে। এর জন্য নতুন অনুরোধ করা যাবে।',
  ],
  'warehousePickupsPickupsIndex.freeThisDayForA': [
    'Free this day for a new request?',
    'নতুন অনুরোধের জন্য এই দিনটি মুক্ত করবেন?',
  ],
  'warehousePickupsPickupsIndex.onlyAfterConfirmingInThe': [
    "Only after confirming in the courier's panel that no request exists for this warehouse on this date. If one does, freeing the slot books a second van against a live request.",
    'কুরিয়ারের প্যানেলে নিশ্চিত হওয়ার পরই করুন যে এই তারিখে এই ওয়্যারহাউসের জন্য কোনো অনুরোধ নেই। থাকলে স্লট মুক্ত করা একটি সক্রিয় অনুরোধের বিপরীতে দ্বিতীয় ভ্যান বুক করে।',
  ],
  'warehousePickupsPickupsIndex.freeing': ['Freeing…', 'মুক্ত হচ্ছে…'],
  'warehousePickupsPickupsIndex.reason': ['Reason', 'কারণ'],
  'warehousePickupsPickupsIndex.atLeastCharactersSayWhat': [
    'At least {minReleaseReason} characters. Say what you checked.',
    'কমপক্ষে {minReleaseReason} অক্ষর। কী যাচাই করেছেন তা লিখুন।',
  ],
  'warehousePickupsPickupsIndex.checkedTheOnePanelNo': [
    'Checked the One panel — no request listed for this date.',
    'One প্যানেল দেখেছি — এই তারিখে কোনো অনুরোধ তালিকাভুক্ত নেই।',
  ],
  'warehousePickupsPickupsIndex.pickupRequested': [
    'Pickup requested.',
    'পিকআপের অনুরোধ করা হয়েছে।',
  ],
  'warehousePickupsPickupsIndex.oneRequestCoversEveryParcel': [
    'One request covers every parcel leaving this warehouse today. Raise it when they are packed and ready to hand over — not when they are manifested.',
    'একটি অনুরোধ আজ এই ওয়্যারহাউস থেকে যাওয়া প্রতিটি পার্সেলকে কভার করে। পার্সেল প্যাক হয়ে হস্তান্তরের জন্য প্রস্তুত হলে এটি করুন — ম্যানিফেস্ট করার সময় নয়।',
  ],
  'warehousePickupsPickupsIndex.requestPickup': ['Request pickup', 'পিকআপের অনুরোধ করুন'],
  'warehousePickupsPickupsIndex.requesting': ['Requesting…', 'অনুরোধ পাঠানো হচ্ছে…'],
  'warehousePickupsPickupsIndex.courier': ['Courier', 'কুরিয়ার'],
  'warehousePickupsPickupsIndex.oneVanPerCourierPer': [
    'One van per courier per building per day — a warehouse handing over to both needs one request each.',
    'প্রতিদিন প্রতিটি বিল্ডিংয়ে প্রতিটি কুরিয়ারের জন্য একটি ভ্যান — দুটি কুরিয়ারকে হস্তান্তর করা ওয়্যারহাউসের প্রতিটির জন্য একটি করে অনুরোধ লাগে।',
  ],
  'warehousePickupsPickupsIndex.parcelsToHandOver': ['Parcels to hand over', 'হস্তান্তরের পার্সেল'],
  'warehousePickupsPickupsIndex.theWholeHandoverNotOne': [
    'The whole handover, not one parcel.',
    'পুরো হস্তান্তর, একটি পার্সেল নয়।',
  ],
  'warehousePrintingPrintingStation.notYet': ['Not yet', 'এখনও নয়'],
  'warehousePrintingPrintingStation.yesTheyPrinted': ['Yes, they printed', 'হ্যাঁ, ছাপা হয়েছে'],
  'warehousePrintingPrintingStation.labelAcrossPage': [
    '{shipmentCount} label{value} across {pageCount} page{value2}.',
    '{pageCount}টি পাতায় {shipmentCount}টি লেবেল{value}{value2}।',
  ],
  'warehousePrintingPrintingStation.couldNotBePrintedAnd': [
    '{failedLength} could not be printed and are NOT in this file',
    '{failedLength}টি ছাপা যায়নি এবং এই ফাইলে নেই',
  ],
  'warehousePrintingPrintingStation.confirmingMarksTheseParcelsAs': [
    'Confirming marks these parcels as labelled and moves them to the picking tab. Only confirm what is actually on paper in front of you.',
    'নিশ্চিত করলে এই পার্সেলগুলো লেবেল লাগানো হিসেবে চিহ্নিত হয় এবং পিকিং ট্যাবে চলে যায়। আপনার সামনে সত্যিই কাগজে যা আছে শুধু তাই নিশ্চিত করুন।',
  ],
  'warehousePrintingPrintingStation.downloadInstead': ['Download instead', 'বরং ডাউনলোড করুন'],
  'warehousePrintingPrintingStation.abandonThisBatch': [
    'Abandon this batch',
    'এই ব্যাচ বাতিল করুন',
  ],
  'warehousePrintingPrintingStation.yesItPrinted': ['Yes, it printed', 'হ্যাঁ, ছাপা হয়েছে'],
  'warehousePrintingPrintingStation.strictProductsOnThisSheet': [
    'Strict products on this sheet show no SKU barcode — each of their units is scanned by its own serial at the packing table. Normal products keep their barcode.',
    'এই শিটের strict পণ্যে SKU বারকোড দেখানো নেই — তাদের প্রতিটি ইউনিট প্যাকিং টেবিলে নিজস্ব সিরিয়াল দিয়ে স্ক্যান হয়। সাধারণ পণ্যে বারকোড থাকে।',
  ],
  'warehousePrintingPrintingStation.lineCouldNotBeAllocated': [
    '{shortfallsLength} line{value} could not be allocated',
    '{shortfallsLength}টি লাইন{value} বরাদ্দ করা যায়নি',
  ],
  'warehousePrintingPrintingStation.theyAreOnTheSheet': [
    'They are on the sheet marked NOT ALLOCATED. The rest of the batch is still walkable; bring those back to a supervisor.',
    'সেগুলো শিটে NOT ALLOCATED চিহ্নিত আছে। ব্যাচের বাকিটা এখনও হেঁটে তোলা যায়; ওই লাইনগুলো সুপারভাইজারের কাছে ফেরত আনুন।',
  ],
  'warehousePrintingPrintingStation.confirmingSendsTheseOrdersTo': [
    'Confirming sends these orders to be picked and then packed.',
    'নিশ্চিত করলে এই অর্ডারগুলো পিক ও তারপর প্যাকের জন্য যায়।',
  ],
  'warehousePrintingPrintingStation.parcelsWhoseLabelIsPrinted': [
    'Parcels whose label is printed but which have not been packed. A packed parcel is not here on purpose — a second label on a sealed box is how two parcels come to carry one waybill.',
    'যে পার্সেলের লেবেল ছাপা হয়েছে কিন্তু প্যাক হয়নি। প্যাক হয়ে যাওয়া পার্সেল ইচ্ছা করেই এখানে নেই — সিল করা বাক্সে দ্বিতীয় লেবেল লাগালে দুটি পার্সেল একই ওয়েবিল বহন করে।',
  ],
  'warehousePrintingPrintingStation.batch': ['Batch', 'ব্যাচ'],
  'warehousePrintingPrintingStation.status': ['Status', 'স্ট্যাটাস'],
  'warehousePrintingPrintingStation.warehouse': ['Warehouse', 'ওয়্যারহাউস'],
  'warehousePrintingPrintingStation.parcels': ['Parcels', 'পার্সেল'],
  'warehousePrintingPrintingStation.created': ['Created', 'তৈরি'],
  'warehousePrintingPrintingStation.printed': ['Printed', 'ছাপা হয়েছে'],
  'warehousePrintingPrintingStation.actions': ['Actions', 'অ্যাকশন'],
  'warehousePrintingPrintingStation.sheetsPrinted': [
    '{printCount} sheets printed',
    '{printCount}টি শিট ছাপা হয়েছে',
  ],
  'warehousePrintingPrintingStation.itPrinted': ['It printed', 'ছাপা হয়েছে'],
  'warehousePrintingPrintingStation.abandon': ['Abandon', 'বাতিল করুন'],
  'warehousePrintingPrintingStation.picked': ['Picked', 'পিক হয়েছে'],
  'warehousePrintingPrintingStation.scanAtThePickStation': [
    'Scan {length} at the pick station →',
    'পিক স্টেশনে {length}টি স্ক্যান করুন →',
  ],
  'warehousePrintingPrintingStation.theseParcelsCarrySerialisedUnits': [
    'These parcels carry serialised units, so their units must be scanned one by one before they can be packed.',
    'এই পার্সেলে সিরিয়ালযুক্ত ইউনিট আছে, তাই প্যাক করার আগে ইউনিটগুলো একটি একটি করে স্ক্যান করতে হবে।',
  ],
  'warehousePrintingPrintingStation.openThePickStation': [
    'Open the pick station →',
    'পিক স্টেশন খুলুন →',
  ],
  'warehousePrintingPrintingStation.labels': ['Labels', 'লেবেল'],
  'warehousePrintingPrintingStation.noStockOnHandAnywhere': [
    'No stock on hand anywhere.',
    'কোথাও হাতে কোনো স্টক নেই।',
  ],
  'warehousePrintingPrintingStation.when': ['When', 'কখন'],
  'warehousePrintingPrintingStation.who': ['Who', 'কে'],
  'warehousePrintingPrintingStation.stickers': ['Stickers', 'স্টিকার'],
  'warehousePrintingPrintingStation.from': ['From', 'থেকে'],
  'warehousePrintingPrintingStation.total': ['Total', 'মোট'],
  'warehousePrintingPrintingStation.noStickersPrintedYetPrint': [
    'No stickers printed yet. Print them from a goods receipt, or find a product above and choose Labels.',
    'এখনও কোনো স্টিকার ছাপা হয়নি। গুডস রিসিপ্ট থেকে ছাপুন, অথবা ওপরে একটি পণ্য খুঁজে ‘লেবেল’ বেছে নিন।',
  ],
  'warehousePrintingPrintingStation.printing': ['Printing', 'ছাপা'],
  'warehousePrintingPrintingStation.labelsFirstThenThePicking': [
    'Labels first, then the picking sheet. Nothing moves until somebody confirms the paper came out.',
    'আগে লেবেল, তারপর পিকিং শিট। কাগজ বেরিয়েছে কেউ নিশ্চিত না করা পর্যন্ত কিছুই এগোয় না।',
  ],
  'warehousePrintingPrintingStation.printingViews': ['Printing views', 'ছাপার ভিউ'],
  'warehousePrintingPrintingStation.shippingLabels': ['Shipping labels', 'শিপিং লেবেল'],
  'warehousePrintingPrintingStation.reprintALabel': ['Reprint a label', 'লেবেল আবার ছাপুন'],
  'warehousePrintingPrintingStation.pickingList': ['Picking list', 'পিকিং তালিকা'],
  'warehousePrintingPrintingStation.pastBatches': ['Past batches', 'আগের ব্যাচ'],
  'warehousePrintingPrintingStation.findAProduct': ['Find a product', 'পণ্য খুঁজুন'],
  'warehousePrintingPrintingStation.labelConfirmedThoseParcelsAre': [
    '{confirmed} label{value} confirmed — those parcels are ready to pick',
    '{confirmed}টি লেবেল নিশ্চিত{value} — সেই পার্সেলগুলো পিকের জন্য প্রস্তুত',
  ],
  'warehousePrintingPrintingStation.parcelWaitingOnALabel': [
    '{length} parcel{value} waiting on a label',
    'লেবেলের অপেক্ষায় {length}টি পার্সেল{value}',
  ],
  'warehousePrintingPrintingStation.building': ['Building…', 'তৈরি হচ্ছে…'],
  'warehousePrintingPrintingStation.printLabels': ['Print labels', 'লেবেল ছাপুন'],
  'warehousePrintingPrintingStation.loadingTheLabelQueue': [
    'Loading the label queue…',
    'লেবেলের কিউ লোড হচ্ছে…',
  ],
  'warehousePrintingPrintingStation.couldNotLoadTheQueue': [
    'Could not load the queue.',
    'কিউ লোড করা যায়নি।',
  ],
  'warehousePrintingPrintingStation.noLabelsWaiting': [
    'No labels waiting',
    'কোনো লেবেল অপেক্ষায় নেই',
  ],
  'warehousePrintingPrintingStation.aParcelAppearsHereOnce': [
    'A parcel appears here once a courier has issued its waybill.',
    'কুরিয়ার ওয়েবিল ইস্যু করলে পার্সেল এখানে দেখা যায়।',
  ],
  'warehousePrintingPrintingStation.didTheLabelsPrint': [
    'Did the labels print?',
    'লেবেল কি ছাপা হয়েছে?',
  ],
  'warehousePrintingPrintingStation.isOnTheFloorOrders': [
    '{batchNumber} is on the floor — {transitioned} orders sent to be picked',
    '{batchNumber} ফ্লোরে আছে — {transitioned}টি অর্ডার পিকের জন্য পাঠানো হয়েছে',
  ],
  'warehousePrintingPrintingStation.batchAbandonedThoseParcelsAre': [
    'Batch abandoned — those parcels are back in the queue',
    'ব্যাচ বাতিল হয়েছে — সেই পার্সেলগুলো আবার কিউতে',
  ],
  'warehousePrintingPrintingStation.labelledParcelReadyToPick': [
    '{length} labelled parcel{value} ready to pick',
    'পিকের জন্য প্রস্তুত {length}টি লেবেল লাগানো পার্সেল{value}',
  ],
  'warehousePrintingPrintingStation.printPickingList': ['Print picking list', 'পিকিং তালিকা ছাপুন'],
  'warehousePrintingPrintingStation.loadingThePickingQueue': [
    'Loading the picking queue…',
    'পিকিং কিউ লোড হচ্ছে…',
  ],
  'warehousePrintingPrintingStation.nothingReadyToPick': [
    'Nothing ready to pick',
    'পিকের জন্য কিছু প্রস্তুত নেই',
  ],
  'warehousePrintingPrintingStation.printAShippingLabelFirst': [
    'Print a shipping label first — a parcel with no label has nothing saying where it goes.',
    'আগে শিপিং লেবেল ছাপুন — লেবেলহীন পার্সেলে কোথায় যাবে তা বলার কিছু নেই।',
  ],
  'warehousePrintingPrintingStation.didThePickingListPrint': [
    'Did the picking list print?',
    'পিকিং তালিকা কি ছাপা হয়েছে?',
  ],
  'warehousePrintingPrintingStation.abandonThisBatch2': [
    'Abandon this batch?',
    'এই ব্যাচ বাতিল করবেন?',
  ],
  'warehousePrintingPrintingStation.thePickingListIsWithdrawn': [
    'The picking list is withdrawn and every parcel on it goes back to the picking queue, unpicked.',
    'পিকিং তালিকা তুলে নেওয়া হয় এবং এর প্রতিটি পার্সেল পিক না হয়ে পিকিং কিউতে ফিরে যায়।',
  ],
  'warehousePrintingPrintingStation.abandonTheBatch': ['Abandon the batch', 'ব্যাচ বাতিল করুন'],
  'warehousePrintingPrintingStation.labelReprinted': [
    '{shipmentCount} label{value} reprinted',
    '{shipmentCount}টি লেবেল আবার ছাপা হয়েছে{value}',
  ],
  'warehousePrintingPrintingStation.whyIsItBeingReprinted': [
    'Why is it being reprinted?',
    'কেন আবার ছাপা হচ্ছে?',
  ],
  'warehousePrintingPrintingStation.eGLabelTornOff': [
    'e.g. label torn off the carton in the aisle',
    'যেমন আইলে কার্টন থেকে লেবেল ছিঁড়ে গেছে',
  ],
  'warehousePrintingPrintingStation.atLeastCharactersItIs': [
    'At least {minReprintReason} characters. It is the only record of why a second label exists for a parcel.',
    'কমপক্ষে {minReprintReason} অক্ষর। একটি পার্সেলের জন্য দ্বিতীয় লেবেল কেন আছে, এটিই তার একমাত্র রেকর্ড।',
  ],
  'warehousePrintingPrintingStation.tickTheParcelSWhose': [
    'Tick the parcel(s) whose label you are reprinting',
    'যে পার্সেলের লেবেল আবার ছাপছেন সেটি টিক দিন',
  ],
  'warehousePrintingPrintingStation.giveAReasonOfAt': [
    'Give a reason of at least {minReprintReason} characters',
    'কমপক্ষে {minReprintReason} অক্ষরের কারণ দিন',
  ],
  'warehousePrintingPrintingStation.reprint': ['Reprint {value}', '{value} আবার ছাপুন'],
  'warehousePrintingPrintingStation.loadingPrintedParcels': [
    'Loading printed parcels…',
    'ছাপা পার্সেল লোড হচ্ছে…',
  ],
  'warehousePrintingPrintingStation.couldNotLoadTheList': [
    'Could not load the list.',
    'তালিকা লোড করা যায়নি।',
  ],
  'warehousePrintingPrintingStation.nothingToReprint': [
    'Nothing to reprint',
    'আবার ছাপার কিছু নেই',
  ],
  'warehousePrintingPrintingStation.aParcelAppearsHereOnce2': [
    'A parcel appears here once its label is printed, and leaves once it is packed.',
    'লেবেল ছাপা হলে পার্সেল এখানে আসে, আর প্যাক হলে চলে যায়।',
  ],
  'warehousePrintingPrintingStation.batchAbandonedThoseParcelsAre2': [
    'Batch abandoned — those parcels are back in the picking queue',
    'ব্যাচ বাতিল হয়েছে — সেই পার্সেলগুলো আবার পিকিং কিউতে',
  ],
  'warehousePrintingPrintingStation.pickedParcelsAreAtThe': [
    '{batchNumber} picked — {picked} parcels are at the packing bench',
    '{batchNumber} পিক হয়েছে — {picked}টি পার্সেল প্যাকিং বেঞ্চে',
  ],
  'warehousePrintingPrintingStation.shortPick': ['Short', 'কম', 'कम'],
  'warehousePrintingPrintingStation.shortPickFor': [
    'Report a short pick on {batchNumber}',
    '{batchNumber} এ কম পাওয়া গেছে জানান',
    '{batchNumber} में कम मिला, बताएं',
  ],
  'warehousePrintingPrintingStation.shortPickTitle': [
    '{batchNumber} — found less than the sheet says',
    '{batchNumber} — শিটের চেয়ে কম পাওয়া গেছে',
    '{batchNumber} — शीट से कम मिला',
  ],
  'warehousePrintingPrintingStation.sheetAsked': [
    'The sheet asks for {expected}',
    'শিটে চাওয়া হয়েছে {expected}',
    'शीट में चाहिए {expected}',
  ],
  'warehousePrintingPrintingStation.oneLess': ['One less', 'একটি কম', 'एक कम'],
  'warehousePrintingPrintingStation.oneMore': ['One more', 'একটি বেশি', 'एक ज़्यादा'],
  'warehousePrintingPrintingStation.record': ['Save', 'সংরক্ষণ', 'सेव करें'],
  'warehousePrintingPrintingStation.recordFound': [
    'Save: found {found} of {expected}',
    'সংরক্ষণ: {expected} এর মধ্যে {found} পাওয়া গেছে',
    'सेव करें: {expected} में से {found} मिले',
  ],
  'warehousePrintingPrintingStation.recordedShort': [
    'Saved: found {found} of {expected}',
    'সংরক্ষিত: {expected} এর মধ্যে {found} পাওয়া গেছে',
    'सेव हुआ: {expected} में से {found} मिले',
  ],
  'warehousePrintingPrintingStation.searchBatches': ['Search batches', 'ব্যাচ খুঁজুন'],
  'warehousePrintingPrintingStation.batchNumberOrderNumberOr': [
    'Batch number, order number or AWB',
    'ব্যাচ নম্বর, অর্ডার নম্বর বা AWB',
  ],
  'warehousePrintingPrintingStation.loadingBatches': ['Loading batches…', 'ব্যাচ লোড হচ্ছে…'],
  'warehousePrintingPrintingStation.couldNotLoadBatches': [
    'Could not load batches.',
    'ব্যাচ লোড করা যায়নি।',
  ],
  'warehousePrintingPrintingStation.pickBatches': ['Pick batches', 'পিক ব্যাচ'],
  'warehousePrintingPrintingStation.noBatchesYet': ['No batches yet.', 'এখনও কোনো ব্যাচ নেই।'],
  'warehousePrintingPrintingStation.nothingMatchesThat': ['Nothing matches that.', 'কিছু মেলেনি।'],
  'warehousePrintingPrintingStation.reprint2': [
    'Reprint {batchNumber}',
    '{batchNumber} আবার ছাপুন',
  ],
  'warehousePrintingPrintingStation.confirmPrinted': [
    'Confirm {batchNumber} printed',
    '{batchNumber} ছাপা হয়েছে নিশ্চিত করুন',
  ],
  'warehousePrintingPrintingStation.abandon2': [
    'Abandon {batchNumber}',
    '{batchNumber} বাতিল করুন',
  ],
  'warehousePrintingPrintingStation.markPicked': [
    'Mark {batchNumber} picked',
    '{batchNumber} পিক হয়েছে চিহ্নিত করুন',
  ],
  'warehousePrintingPrintingStation.markThisBatchPicked': [
    'Mark this batch picked?',
    'এই ব্যাচ পিক হয়েছে চিহ্নিত করবেন?',
  ],
  'warehousePrintingPrintingStation.itsParcelSAreRecorded': [
    'Its {shipmentCount} parcel(s) are recorded as picked and go to the packing bench; any with serialised units stay behind for the pick station.',
    'এর {shipmentCount}টি পার্সেল পিক হয়েছে বলে রেকর্ড হয় এবং প্যাকিং বেঞ্চে যায়; সিরিয়ালযুক্ত ইউনিট থাকলে সেগুলো পিক স্টেশনের জন্য পেছনে থেকে যায়।',
  ],
  'warehousePrintingPrintingStation.theBatchIsWithdrawnAnd': [
    'The batch is withdrawn and its {value} parcel(s) go back to the picking queue, unpicked.',
    'ব্যাচ তুলে নেওয়া হয় এবং এর {value}টি পার্সেল পিক না হয়ে পিকিং কিউতে ফিরে যায়।',
  ],
  'warehousePrintingPrintingStation.markPicked2': ['Mark picked', 'পিক হয়েছে চিহ্নিত করুন'],
  'warehousePrintingPrintingStation.productNameSkuOrBarcode': [
    'Product name, SKU or barcode',
    'পণ্যের নাম, SKU বা বারকোড',
  ],
  'warehousePrintingPrintingStation.whereIsIt': ['Where is it?', 'এটি কোথায়?'],
  'warehousePrintingPrintingStation.typeAtLeastTwoCharacters': [
    'Type at least two characters. Every bin holding the product is shown, including returns and quarantine — stock on the returns bench is still where it is.',
    'কমপক্ষে দুটি অক্ষর লিখুন। পণ্যটি যে বিনেই আছে তা দেখানো হয়, রিটার্ন ও কোয়ারেন্টাইনসহ — রিটার্ন বেঞ্চের স্টক যেখানে আছে সেখানেই আছে।',
  ],
  'warehousePrintingPrintingStation.looking': ['Looking…', 'খোঁজা হচ্ছে…'],
  'warehousePrintingPrintingStation.couldNotSearch': ['Could not search.', 'খোঁজা যায়নি।'],
  'warehousePrintingPrintingStation.howManyLabelsFor': [
    'How many labels for {skuCode}?',
    '{skuCode}-এর কতগুলো লেবেল?',
  ],
  'warehousePrintingPrintingStation.notSellable': ['not sellable', 'বিক্রয়যোগ্য নয়'],
  'warehousePrintingPrintingStation.recentlyPrintedStickers': [
    'Recently printed stickers',
    'সম্প্রতি ছাপা স্টিকার',
  ],
  'warehousePrintingPrintingStation.everyProductLabelSheetBuilt': [
    'Every product-label sheet built here or from a goods receipt, newest first.',
    'এখানে বা গুডস রিসিপ্ট থেকে তৈরি প্রতিটি পণ্য-লেবেল শিট, নতুনটি আগে।',
  ],
  'warehousePrintingPrintingStation.loading': ['Loading…', 'লোড হচ্ছে…'],
  'warehousePrintingPrintingStation.couldNotLoadTheSticker': [
    'Could not load the sticker history.',
    'স্টিকারের ইতিহাস লোড করা যায়নি।',
  ],
  'warehousePrintingPrintingStation.receipt': ['Receipt {value}', 'রিসিপ্ট {value}'],
  'warehousePrintingSelectionTable.order': ['Order', 'অর্ডার'],
  'warehousePrintingSelectionTable.courier': ['Courier', 'কুরিয়ার'],
  'warehousePrintingSelectionTable.destination': ['Destination', 'গন্তব্য'],
  'warehousePrintingSelectionTable.items': ['Items', 'আইটেম'],
  'warehousePrintingSelectionTable.printed': ['Printed', 'ছাপা হয়েছে'],
  'warehousePrintingSelectionTable.parcels': ['Parcels', 'পার্সেল'],
  'warehousePrintingSelectionTable.clearSelection': ['Clear selection', 'নির্বাচন মুছুন'],
  'warehousePrintingSelectionTable.selectEveryParcel': [
    'Select every parcel',
    'প্রতিটি পার্সেল বেছে নিন',
  ],
  'warehousePrintingSelectionTable.select': ['Select {orderNumber}', '{orderNumber} বেছে নিন'],
  'warehouseReceiveReceiveDetailView.productS': [
    '{companyName} · {linesLength} product(s)',
    '{companyName} · {linesLength}টি পণ্য',
  ],
  'warehouseReceiveReceiveDetailView.cancelReceipt': ['Cancel receipt', 'রিসিপ্ট বাতিল করুন'],
  'warehouseReceiveReceiveDetailView.expected': [
    'expected {expectedQty}',
    'প্রত্যাশিত {expectedQty}',
  ],
  'warehouseReceiveReceiveDetailView.expectedLabel': ['Expected', 'প্রত্যাশিত'],
  'warehouseReceiveReceiveDetailView.unitCost': ['Unit cost {value}', 'ইউনিট খরচ {value}'],
  'warehouseReceiveReceiveDetailView.damaged': ['Damaged {value}', 'ক্ষতিগ্রস্ত {value}'],
  'warehouseReceiveReceiveDetailView.mfg': ['Mfg {value}', 'উৎপাদন {value}'],
  'warehouseReceiveReceiveDetailView.exp': ['Exp {value}', 'মেয়াদ {value}'],
  'warehouseReceiveReceiveDetailView.addAStorageBin': [
    'Add a storage bin',
    'একটি স্টোরেজ বিন যোগ করুন',
  ],
  'warehouseReceiveReceiveDetailView.stockWrittenThisReceiptIs': [
    'Stock written. This receipt is now history.',
    'স্টক লেখা হয়েছে। এই রিসিপ্ট এখন ইতিহাস।',
  ],
  'warehouseReceiveReceiveDetailView.keepIt': ['Keep it', 'রেখে দিন'],
  'warehouseReceiveReceiveDetailView.nothingHasBeenWrittenTo': [
    'Nothing has been written to stock yet, so nothing is removed — the receipt simply leaves the queue. A receipt that has already been completed cannot be cancelled; correct that with a stock adjustment, where the movement is visible.',
    'স্টকে এখনও কিছু লেখা হয়নি, তাই কিছু সরানো হয় না — রিসিপ্ট শুধু কিউ ছেড়ে যায়। যে রিসিপ্ট সম্পন্ন হয়ে গেছে তা বাতিল করা যায় না; স্টক সমন্বয় দিয়ে সংশোধন করুন, যেখানে মুভমেন্ট দেখা যায়।',
  ],
  'warehouseReceiveReceiveDetailView.loading': ['Loading…', 'লোড হচ্ছে…'],
  'warehouseReceiveReceiveDetailView.failedToLoad': ['Failed to load.', 'লোড করা যায়নি।'],
  'warehouseReceiveReceiveDetailView.goodsReceiptNotFound': [
    'Goods receipt not found.',
    'গুডস রিসিপ্ট পাওয়া যায়নি।',
  ],
  'warehouseReceiveReceiveDetailView.startedReceivingRecordEachProduct': [
    'Started receiving — record each product below.',
    'গ্রহণ শুরু হয়েছে — নিচে প্রতিটি পণ্য রেকর্ড করুন।',
  ],
  'warehouseReceiveReceiveDetailView.recordedLineS': [
    'Recorded {length} line(s).',
    '{length}টি লাইন রেকর্ড হয়েছে।',
  ],
  'warehouseReceiveReceiveDetailView.receiptCompletedStockWritten': [
    'Receipt completed — stock written.',
    'রিসিপ্ট সম্পন্ন — স্টক লেখা হয়েছে।',
  ],
  'warehouseReceiveReceiveDetailView.warehouse': ['Warehouse', 'ওয়্যারহাউস'],
  'warehouseReceiveReceiveDetailView.receiveQueue': ['Receive queue', 'রিসিভ কিউ'],
  'warehouseReceiveReceiveDetailView.legOf': [' · leg of ', ' · এর লেগ: '],
  'warehouseReceiveReceiveDetailView.starting': ['Starting…', 'শুরু হচ্ছে…'],
  'warehouseReceiveReceiveDetailView.startReceiving': ['Start receiving', 'গ্রহণ শুরু করুন'],
  'warehouseReceiveReceiveDetailView.building': ['Building…', 'তৈরি হচ্ছে…'],
  'warehouseReceiveReceiveDetailView.printProductLabels': [
    'Print product labels',
    'পণ্যের লেবেল ছাপুন',
  ],
  'warehouseReceiveReceiveDetailView.recording': ['Recording…', 'রেকর্ড হচ্ছে…'],
  'warehouseReceiveReceiveDetailView.recordAllProducts': [
    'Record all products',
    'সব পণ্য রেকর্ড করুন',
  ],
  'warehouseReceiveReceiveDetailView.completing': ['Completing…', 'সম্পন্ন হচ্ছে…'],
  'warehouseReceiveReceiveDetailView.complete': ['Complete', 'সম্পন্ন'],
  'warehouseReceiveReceiveDetailView.saveCountsAndComplete': [
    'Save counts & complete',
    'গণনা সংরক্ষণ করে সম্পন্ন করুন',
  ],
  'warehouseReceiveReceiveDetailView.notCounted': ['Not counted', 'গণনা হয়নি'],
  'warehouseReceiveReceiveDetailView.notCountedList': [
    'Not counted yet: {skus}. Type a received quantity for each (0 if none arrived) and record it.',
    'এখনও গণনা করা হয়নি: {skus}। প্রতিটির গৃহীত পরিমাণ লিখুন (কিছু না এলে 0) এবং সংরক্ষণ করুন।',
  ],
  'warehouseReceiveReceiveDetailView.notCountedStockNothing': [
    'Not counted: {skus}. Nothing will be stocked for these products.',
    'গণনা হয়নি: {skus}। এই পণ্যগুলোর জন্য কোনো স্টক যোগ হবে না।',
  ],
  'warehouseReceiveReceiveDetailView.damagedWithoutReceived': [
    '{sku} has a damaged quantity but no received quantity. Enter the received quantity first (0 if none arrived).',
    '{sku}-এর ক্ষতিগ্রস্ত পরিমাণ আছে কিন্তু গৃহীত পরিমাণ নেই। আগে গৃহীত পরিমাণ লিখুন (কিছু না এলে 0)।',
  ],
  'warehouseReceiveReceiveDetailView.client': ['Client', 'ক্লায়েন্ট'],
  'warehouseReceiveReceiveDetailView.clientEmail': ['Client email', 'ক্লায়েন্টের ইমেইল'],
  'warehouseReceiveReceiveDetailView.clientRef': ['Client ref', 'ক্লায়েন্টের রেফ'],
  'warehouseReceiveReceiveDetailView.status': ['Status', 'স্ট্যাটাস'],
  'warehouseReceiveReceiveDetailView.expectedArrival': ['Expected arrival', 'প্রত্যাশিত আগমন'],
  'warehouseReceiveReceiveDetailView.declared': ['Declared', 'ঘোষিত'],
  'warehouseReceiveReceiveDetailView.receivedBy': ['Received by', 'যিনি গ্রহণ করেছেন'],
  'warehouseReceiveReceiveDetailView.receivedAt': ['Received at', 'গ্রহণের সময়'],
  'warehouseReceiveReceiveDetailView.discrepancy': ['Discrepancy', 'গরমিল'],
  'warehouseReceiveReceiveDetailView.countedDifferently': [
    'Counted differently',
    'ভিন্নভাবে গোনা হয়েছে',
  ],
  'warehouseReceiveReceiveDetailView.countedAgainstExpected': [
    '{sku}: counted {got} against {want} expected',
    '{sku}: {want} প্রত্যাশার বিপরীতে {got} গোনা হয়েছে',
  ],
  'warehouseReceiveReceiveDetailView.notes': ['Notes', 'নোট'],
  'warehouseReceiveReceiveDetailView.products': ['Products', 'পণ্য'],
  'warehouseReceiveReceiveDetailView.perUnitTracked': [
    ' · per-unit tracked',
    ' · প্রতি ইউনিটে ট্র্যাক করা',
  ],
  'warehouseReceiveReceiveDetailView.dmg': [' ({damagedQty} dmg)', ' ({damagedQty}টি ক্ষতিগ্রস্ত)'],
  'warehouseReceiveReceiveDetailView.receivedQty': ['Received qty', 'গৃহীত পরিমাণ'],
  'warehouseReceiveReceiveDetailView.damaged2': ['Damaged', 'ক্ষতিগ্রস্ত'],
  'warehouseReceiveReceiveDetailView.putawayBin': ['Putaway bin', 'রাখার বিন'],
  'warehouseReceiveReceiveDetailView.thisWarehouseHasNoBin': [
    '— this warehouse has no bin to put stock in —',
    '— এই ওয়্যারহাউসে স্টক রাখার মতো কোনো বিন নেই —',
  ],
  'warehouseReceiveReceiveDetailView.selectBin': ['— select bin —', '— বিন বেছে নিন —'],
  'warehouseReceiveReceiveDetailView.supplierSerialsFor': [
    'Supplier serials for {skuCode}',
    '{skuCode}-এর সরবরাহকারীর সিরিয়াল',
  ],
  'warehouseReceiveReceiveDetailView.scanWhatTheSupplierPrinted': [
    'Scan what the supplier printed. Skip any they did not serialize — Skydrop prints a serial for each of those at completion.',
    'সরবরাহকারী যা ছেপেছে তা স্ক্যান করুন। যেগুলোর সিরিয়াল নেই সেগুলো বাদ দিন — সম্পন্ন করার সময় Skydrop তাদের প্রতিটির জন্য সিরিয়াল ছাপে।',
  ],
  'warehouseReceiveReceiveDetailView.completeThisReceiptAndWrite': [
    'Complete this receipt and write stock?',
    'এই রিসিপ্ট সম্পন্ন করে স্টক লিখবেন?',
  ],
  'warehouseReceiveReceiveDetailView.stockIsWrittenForWhat': [
    "Stock is written for what was counted on each of {companyName}'s products and the receipt closes. It cannot be cancelled afterwards — a mistake is corrected with a stock adjustment.",
    '{companyName}-এর প্রতিটি পণ্যে যা গোনা হয়েছে তার স্টক লেখা হয় এবং রিসিপ্ট বন্ধ হয়। এর পর আর বাতিল করা যায় না — ভুল হলে স্টক সমন্বয় দিয়ে সংশোধন করা হয়।',
  ],
  'warehouseReceiveReceiveDetailView.completeAndWriteStock': [
    'Complete and write stock',
    'সম্পন্ন করে স্টক লিখুন',
  ],
  'warehouseReceiveReceiveDetailView.cancel': [
    'Cancel {receiptNumber}?',
    '{receiptNumber} বাতিল করবেন?',
  ],
  'warehouseReceiveReceiveDetailView.cancelling': ['Cancelling…', 'বাতিল হচ্ছে…'],
  'warehouseReceiveReceiveDetailView.why': ['Why', 'কেন'],
  'warehouseReceiveReceiveDetailView.atLeast10CharactersRecorded': [
    'At least 10 characters — recorded on the receipt',
    'কমপক্ষে 10 অক্ষর — রিসিপ্টে রেকর্ড হয়',
  ],
  'warehouseReceiveReceiveIndex.allStatuses': ['All statuses', 'সব স্ট্যাটাস'],
  'warehouseReceiveReceiveIndex.pendingAndArriving': ['Pending & arriving', 'অপেক্ষমাণ ও আসছে'],
  'warehouseReceiveReceiveIndex.allClients': ['All clients', 'সব ক্লায়েন্ট'],
  'warehouseReceiveReceiveIndex.allWarehouses': ['All warehouses', 'সব ওয়্যারহাউস'],
  'warehouseReceiveReceiveIndex.receipt': ['Receipt', 'রিসিপ্ট'],
  'warehouseReceiveReceiveIndex.consignment': ['Consignment', 'কনসাইনমেন্ট'],
  'warehouseReceiveReceiveIndex.client': ['Client', 'ক্লায়েন্ট'],
  'warehouseReceiveReceiveIndex.status': ['Status', 'স্ট্যাটাস'],
  'warehouseReceiveReceiveIndex.products': ['Products', 'পণ্য'],
  'warehouseReceiveReceiveIndex.declared': ['Declared', 'ঘোষিত'],
  'warehouseReceiveReceiveIndex.lastUpdate': ['Last update', 'সর্বশেষ হালনাগাদ'],
  'warehouseReceiveReceiveIndex.filterByClient': [
    'Filter by client',
    'ক্লায়েন্ট অনুযায়ী ফিল্টার',
  ],
  'warehouseReceiveReceiveIndex.warehouse': ['Warehouse', 'ওয়্যারহাউস'],
  'warehouseReceiveReceiveIndex.filterByWarehouse': [
    'Filter by warehouse',
    'ওয়্যারহাউস অনুযায়ী ফিল্টার',
  ],
  'warehouseReceiveReceiveIndex.loadingGoodsReceipts': [
    'Loading goods receipts…',
    'গুডস রিসিপ্ট লোড হচ্ছে…',
  ],
  'warehouseReceiveReceiveIndex.failedToLoad': ['Failed to load.', 'লোড করা যায়নি।'],
  'warehouseReceiveReceiveIndex.noGoodsReceiptsMatch': [
    'No goods receipts match',
    'কোনো গুডস রিসিপ্ট মেলেনি',
  ],
  'warehouseReceiveReceiveIndex.clientsDeclareStockAsA': [
    'Clients declare stock as a consignment from Inbound in their portal before shipping. Once it arrives, its goods receipt appears here for the warehouse team to count.',
    'ক্লায়েন্টরা পাঠানোর আগে নিজেদের পোর্টালে Inbound থেকে কনসাইনমেন্ট হিসেবে স্টক ঘোষণা করেন। সেটি পৌঁছালে তার গুডস রিসিপ্ট এখানে দেখা যায়, ওয়্যারহাউস টিমের গোনার জন্য।',
  ],
  'warehouseReceiveReceiveIndex.goodsReceipts': ['Goods receipts', 'গুডস রিসিপ্ট'],
  'warehouseReceiveReceiveIndex.goodsReceiptsPages': ['Goods receipts pages', 'গুডস রিসিপ্টের পেজ'],
  'warehouseRtoAwaitingReturns.parcel': ['Parcel', 'পার্সেল'],
  'warehouseRtoAwaitingReturns.order': ['Order', 'অর্ডার'],
  'warehouseRtoAwaitingReturns.items': ['Items', 'আইটেম'],
  'warehouseRtoAwaitingReturns.courierSays': ['Courier says', 'কুরিয়ার বলছে'],
  'warehouseRtoAwaitingReturns.waiting': ['Waiting', 'অপেক্ষায়'],
  'warehouseRtoAwaitingReturns.loadThisAwbIntoThe': [
    'Load this AWB into the receive box',
    'এই AWB রিসিভ বাক্সে লোড করুন',
  ],
  'warehouseRtoAwaitingReturns.justNow': ['just now', 'এইমাত্র'],
  'warehouseRtoAwaitingReturns.nothingWaitingToBeReceived': [
    'Nothing waiting to be received',
    'গ্রহণের অপেক্ষায় কিছু নেই',
  ],
  'warehouseRtoAwaitingReturns.everyParcelACourierHas': [
    'Every parcel a courier has marked returned has been received here.',
    'কুরিয়ার যে পার্সেলগুলো ফেরত বলে চিহ্নিত করেছে তার প্রতিটি এখানে গ্রহণ করা হয়েছে।',
  ],
  'warehouseRtoAwaitingReturns.noReturnsInTransit': [
    'No returns in transit',
    'পথে কোনো রিটার্ন নেই',
  ],
  'warehouseRtoAwaitingReturns.nothingIsCurrentlyOnIts': [
    'Nothing is currently on its way back to the warehouse.',
    'এই মুহূর্তে ওয়্যারহাউসে ফেরার পথে কিছু নেই।',
  ],
  'warehouseRtoAwaitingReturns.returns': ['Returns', 'রিটার্ন'],
  'warehouseRtoOpenReturns.couldNotReadOpenReturns': [
    'Could not read open returns. The station below still works if you have an AWB.',
    'খোলা রিটার্ন পড়া যায়নি। AWB থাকলে নিচের স্টেশন এখনও কাজ করে।',
  ],
  'warehouseRtoOpenReturns.parcel': ['Parcel', 'পার্সেল'],
  'warehouseRtoOpenReturns.client': ['Client', 'ক্লায়েন্ট'],
  'warehouseRtoOpenReturns.received': ['Received', 'গৃহীত'],
  'warehouseRtoOpenReturns.items': ['Items', 'আইটেম'],
  'warehouseRtoOpenReturns.open': ['Open', 'খুলুন'],
  'warehouseRtoOpenReturns.nothingWaitingAReturnAppears': [
    'Nothing waiting. A return appears here once it has been received and until it is finalised.',
    'অপেক্ষায় কিছু নেই। রিটার্ন গ্রহণ করা হলে এখানে আসে এবং চূড়ান্ত না হওয়া পর্যন্ত থাকে।',
  ],
  'warehouseRtoOpenReturns.uninspected': [
    '· {uninspectedCount} uninspected',
    '· {uninspectedCount}টি পরীক্ষা হয়নি',
  ],
  'warehouseRtoOpenReturns.undecided': [
    '{undecidedCount} undecided',
    '{undecidedCount}টি সিদ্ধান্তহীন',
  ],
  'warehouseRtoOpenReturns.workIt': ['Work it', 'কাজ করুন'],
  'warehouseRtoOpenReturns.readingTheBench': ['Reading the bench…', 'বেঞ্চ পড়া হচ্ছে…'],
  'warehouseRtoOpenReturns.returnsOnTheBench': ['Returns on the bench', 'বেঞ্চে থাকা রিটার্ন'],
  'warehouseRtoPutawayPanel.anEarlierVersionOfFinalise': [
    'An earlier version of finalise left these in the returns hold. They stay unsellable until they are on a shelf — returns finalised now go straight back into stock.',
    'চূড়ান্ত করার একটি আগের সংস্করণ এগুলো রিটার্ন হোল্ডে ফেলে রেখেছিল। শেলফে না রাখা পর্যন্ত এগুলো বিক্রয়ের অযোগ্য থাকে — এখন চূড়ান্ত করা রিটার্ন সরাসরি স্টকে ফিরে যায়।',
  ],
  'warehouseRtoPutawayPanel.unknownError': ['unknown error', 'অজানা ত্রুটি'],
  'warehouseRtoPutawayPanel.couldNotLoadBinsFor': [
    'Could not load bins for this warehouse — {value}.',
    'এই ওয়্যারহাউসের বিন লোড করা যায়নি — {value}।',
  ],
  'warehouseRtoPutawayPanel.unit': ['{quantity} unit{value}', '{quantity}টি ইউনিট{value}'],
  'warehouseRtoPutawayPanel.noSuggestionPickAShelf': [
    'no suggestion — pick a shelf',
    'কোনো পরামর্শ নেই — একটি শেলফ বেছে নিন',
  ],
  'warehouseRtoPutawayPanel.chooseAShelf': ['Choose a shelf…', 'একটি শেলফ বেছে নিন…'],
  'warehouseRtoPutawayPanel.theRestStayInHold': [
    'The rest stay in hold until they have a shelf.',
    'বাকিগুলো শেলফ না পাওয়া পর্যন্ত হোল্ডে থাকে।',
  ],
  'warehouseRtoPutawayPanel.pickedFromHere': ['picked from here', 'এখান থেকে পিক করা হয়েছিল'],
  'warehouseRtoPutawayPanel.whereThisSkuLives': ['where this SKU lives', 'যেখানে এই SKU থাকে'],
  'warehouseRtoPutawayPanel.lineShelvedNowSellable': [
    '{movedCount} line{value} shelved — now sellable.',
    '{movedCount}টি লাইন{value} শেলফে রাখা হয়েছে — এখন বিক্রয়যোগ্য।',
  ],
  'warehouseRtoPutawayPanel.shelf': ['Shelf', 'শেলফ'],
  'warehouseRtoPutawayPanel.shelfFor': ['Shelf for {skuCode}', '{skuCode}-এর শেলফ'],
  'warehouseRtoPutawayPanel.suggestedShelf': ['Suggested shelf', 'প্রস্তাবিত শেলফ'],
  'warehouseRtoPutawayPanel.suggested': [' — suggested', ' — প্রস্তাবিত'],
  'warehouseRtoPutawayPanel.shelving': ['Shelving…', 'শেলফে রাখা হচ্ছে…'],
  'warehouseRtoPutawayPanel.shelveAll': ['Shelve all {length}', 'সব {length}টি শেলফে রাখুন'],
  'warehouseRtoPutawayPanel.shelveOf': [
    'Shelve {length} of {length2}',
    '{length2}-এর মধ্যে {length}টি শেলফে রাখুন',
  ],
  'warehouseRtoPutawayPanel.shelveTheseReturns': [
    'Shelve these returns?',
    'এই রিটার্নগুলো শেলফে রাখবেন?',
  ],
  'warehouseRtoPutawayPanel.ofLineSMoveOut': [
    '{length} of {length2} line(s) move out of the returns hold onto the chosen shelves and become sellable at once.',
    '{length2}-এর মধ্যে {length}টি লাইন রিটার্ন হোল্ড ছেড়ে বাছা শেলফে যায় এবং সঙ্গে সঙ্গে বিক্রয়যোগ্য হয়।',
  ],
  'warehouseRtoPutawayPanel.shelveNow': ['Shelve now', 'এখনই শেলফে রাখুন'],
  'warehouseRtoRtoItemRow.qty': ['qty {quantity}', 'পরিমাণ {quantity}'],
  'warehouseRtoRtoItemRow.inspected': ['Inspected', 'পরীক্ষা হয়েছে'],
  'warehouseRtoRtoItemRow.whatEachChoiceDoes': ['What each choice does', 'প্রতিটি পছন্দ কী করে'],
  'warehouseRtoRtoItemRow.removeRow': ['Remove row', 'সারি সরান'],
  'warehouseRtoRtoItemRow.addRow': ['Add row', 'সারি যোগ করুন'],
  'warehouseRtoRtoItemRow.oneDecisionForAll': [
    'One decision for all {quantity}',
    'সব {quantity}টির জন্য একটি সিদ্ধান্ত',
  ],
  'warehouseRtoRtoItemRow.splitByQuantity': ['Split by quantity', 'পরিমাণ ভাগ করুন'],
  'warehouseRtoRtoItemRow.openThePictureOfIn': [
    'Open the picture of {productName} in a new tab',
    '{productName}-এর ছবি নতুন ট্যাবে খুলুন',
  ],
  'warehouseRtoRtoItemRow.goodSellableAsNew': [
    'Good — sellable as new',
    'ভালো — নতুনের মতো বিক্রয়যোগ্য',
  ],
  'warehouseRtoRtoItemRow.damaged': ['Damaged', 'ক্ষতিগ্রস্ত'],
  'warehouseRtoRtoItemRow.missingFromTheBox': ['Missing from the box', 'বাক্সে নেই'],
  'warehouseRtoRtoItemRow.putBackInStock': ['Put back in stock', 'স্টকে ফিরিয়ে দিন'],
  'warehouseRtoRtoItemRow.sellableImmediatelyAtFinaliseIt': [
    'Sellable immediately: at finalise it moves out of the returns hold onto the floor bin — or, when this warehouse tracks bins, back to the shelf it was picked from.',
    'সঙ্গে সঙ্গে বিক্রয়যোগ্য: চূড়ান্ত করার সময় এটি রিটার্ন হোল্ড থেকে ফ্লোর বিনে যায় — অথবা এই ওয়্যারহাউস বিন ট্র্যাক করলে যে শেলফ থেকে পিক হয়েছিল সেখানে ফেরে।',
  ],
  'warehouseRtoRtoItemRow.keepAsideDamaged': [
    'Keep aside (damaged)',
    'আলাদা করে রাখুন (ক্ষতিগ্রস্ত)',
  ],
  'warehouseRtoRtoItemRow.movesFromTheReturnsHold': [
    'Moves from the returns hold into this warehouse’s Damaged bin at finalise — kept for the client, never sellable, and no inbound freight is charged. Finalise refuses if the warehouse has no Damaged bin. To send it back or scrap it later: Inventory → Adjustments, a decrease from the Damaged bin with reason “returned to seller” or “damaged in warehouse”.',
    'চূড়ান্ত করার সময় রিটার্ন হোল্ড থেকে এই ওয়্যারহাউসের Damaged বিনে যায় — ক্লায়েন্টের জন্য রাখা, কখনো বিক্রয়যোগ্য নয়, এবং ইনবাউন্ড ফ্রেইট চার্জ হয় না। ওয়্যারহাউসে Damaged বিন না থাকলে চূড়ান্ত করা প্রত্যাখ্যাত হয়। পরে ফেরত পাঠাতে বা স্ক্র্যাপ করতে: Inventory → Adjustments, Damaged বিন থেকে কমানো, কারণ “returned to seller” বা “damaged in warehouse” দিয়ে।',
  ],
  'warehouseRtoRtoItemRow.writeOffNotSellable': [
    'Write off (not sellable)',
    'অবলোপন করুন (বিক্রয়ের অযোগ্য)',
  ],
  'warehouseRtoRtoItemRow.removedFromTheReturnsHold': [
    'Removed from the returns hold at finalise, and from stock for good. The client is charged this unit’s share of inbound freight; any refund for the goods is decided on the damage ticket.',
    'চূড়ান্ত করার সময় রিটার্ন হোল্ড থেকে এবং চিরতরে স্টক থেকে সরে যায়। ক্লায়েন্টের কাছ থেকে এই ইউনিটের ইনবাউন্ড ফ্রেইটের অংশ নেওয়া হয়; পণ্যের জন্য কোনো ফেরত ড্যামেজ টিকিটে ঠিক হয়।',
  ],
  'warehouseRtoRtoItemRow.decideLater': ['Decide later', 'পরে সিদ্ধান্ত'],
  'warehouseRtoRtoItemRow.staysInTheReturnsHold': [
    'Stays in the returns hold, unsellable. The parcel cannot be finalised until every line has a decision.',
    'রিটার্ন হোল্ডে থাকে, বিক্রয়ের অযোগ্য। প্রতিটি লাইনে সিদ্ধান্ত না থাকলে পার্সেল চূড়ান্ত করা যায় না।',
  ],
  'warehouseRtoRtoItemRow.everythingReceivedWaitsInThe': [
    'Everything received waits in the returns hold until you decide. Put back in stock: sellable immediately (the floor bin, or its old shelf when bins are tracked). Keep aside (damaged): the Damaged bin, kept for the client and never sold. Write off: removed from the returns hold and from stock, and the client is charged its share of inbound freight. Decide later: stays in the returns hold; the parcel cannot be finalised until you choose.',
    'সিদ্ধান্ত না নেওয়া পর্যন্ত যা গ্রহণ করা হয়েছে সবই রিটার্ন হোল্ডে অপেক্ষা করে। স্টকে ফিরিয়ে দিন: সঙ্গে সঙ্গে বিক্রয়যোগ্য (ফ্লোর বিন, অথবা বিন ট্র্যাক করা হলে আগের শেলফ)। আলাদা করে রাখুন (ক্ষতিগ্রস্ত): Damaged বিন, ক্লায়েন্টের জন্য রাখা এবং কখনো বিক্রি হয় না। অবলোপন: রিটার্ন হোল্ড ও স্টক থেকে সরে যায়, এবং ক্লায়েন্টের কাছ থেকে ইনবাউন্ড ফ্রেইটের অংশ নেওয়া হয়। পরে সিদ্ধান্ত: রিটার্ন হোল্ডে থাকে; আপনি বেছে না নেওয়া পর্যন্ত পার্সেল চূড়ান্ত করা যায় না।',
  ],
  'warehouseRtoRtoItemRow.condition': ['Condition', 'অবস্থা'],
  'warehouseRtoRtoItemRow.whatYouFoundInThe': [
    'What you found in the box. Damaged or Missing opens a damage ticket to the client, which is where any refund is decided.',
    'বাক্সে আপনি যা পেয়েছেন। ক্ষতিগ্রস্ত বা বাক্সে-নেই বেছে নিলে ক্লায়েন্টের কাছে একটি ড্যামেজ টিকিট খোলে, যেখানে ফেরতের সিদ্ধান্ত হয়।',
  ],
  'warehouseRtoRtoItemRow.whatHappensToIt': ['What happens to it', 'এটির কী হবে'],
  'warehouseRtoRtoItemRow.notes': ['Notes', 'নোট'],
  'warehouseRtoRtoItemRow.optionalInspectionNotes': [
    'Optional inspection notes',
    'ঐচ্ছিক পরীক্ষার নোট',
  ],
  'warehouseRtoRtoItemRow.unitsRow': ['Units (row {value})', 'ইউনিট (সারি {value})'],
  'warehouseRtoRtoItemRow.unitsInRow': ['Units in row {value}', 'সারি {value}-এর ইউনিট'],
  'warehouseRtoRtoItemRow.conditionRow': ['Condition, row {value}', 'অবস্থা, সারি {value}'],
  'warehouseRtoRtoItemRow.whatHappensToThem': ['What happens to them', 'এগুলোর কী হবে'],
  'warehouseRtoRtoItemRow.whatHappensToThemRow': [
    'What happens to them, row {value}',
    'এগুলোর কী হবে, সারি {value}',
  ],
  'warehouseRtoRtoItemRow.optional': ['Optional', 'ঐচ্ছিক'],
  'warehouseRtoRtoItemRow.notesRow': ['Notes, row {value}', 'নোট, সারি {value}'],
  'warehouseRtoRtoItemRow.saving': ['Saving…', 'সংরক্ষণ হচ্ছে…'],
  'warehouseRtoRtoItemRow.saveInspection': ['Save inspection', 'পরীক্ষা সংরক্ষণ করুন'],
  'warehouseRtoRtoStation.receive': ['Receive', 'গ্রহণ'],
  'warehouseRtoRtoStation.failedToLoadShipment': [
    'Failed to load shipment.',
    'শিপমেন্ট লোড করা যায়নি।',
  ],
  'warehouseRtoRtoStation.aReturnCannotBeFinalised': [
    '{value}{value2}A return cannot be finalised until every line has a decision — the server will say so.',
    '{value}{value2}প্রতিটি লাইনে সিদ্ধান্ত না থাকলে রিটার্ন চূড়ান্ত করা যায় না — সার্ভার তা জানাবে।',
  ],
  'warehouseRtoRtoStation.operationFailed': ['Operation failed', 'অপারেশন ব্যর্থ হয়েছে'],
  'warehouseRtoRtoStation.awbIsRequired': ['AWB is required.', 'AWB লাগবে।'],
  'warehouseRtoRtoStation.alreadyReceivedEarlierOpeningShipment': [
    'Already received earlier — opening shipment {value}.',
    'আগেই গ্রহণ করা হয়েছে — শিপমেন্ট {value} খোলা হচ্ছে।',
  ],
  'warehouseRtoRtoStation.thisWarehouseHasNoReturns': [
    ' This warehouse has no returns hold bin, so the units are not on the stock ledger until you finalise — create one under Warehouse → Bins.',
    ' এই ওয়্যারহাউসে রিটার্ন হোল্ড বিন নেই, তাই চূড়ান্ত না করা পর্যন্ত ইউনিটগুলো স্টক খতিয়ানে থাকে না — Warehouse → Bins-এ একটি তৈরি করুন।',
  ],
  'warehouseRtoRtoStation.theCourierHasHandedThese': [
    'The courier has handed these back and nobody has received them here yet. Receiving one is what starts its inspection — nothing does it automatically, on purpose. Click a parcel to load it into the station.',
    'কুরিয়ার এগুলো ফেরত দিয়েছে এবং এখানে এখনও কেউ গ্রহণ করেনি। একটি গ্রহণ করাই তার পরীক্ষা শুরু করে — ইচ্ছা করেই কিছু নিজে থেকে হয় না। স্টেশনে লোড করতে একটি পার্সেলে ক্লিক করুন।',
  ],
  'warehouseRtoRtoStation.onTheirWayBackNothing': [
    'On their way back. Nothing to do yet — this is here so the bench knows what is coming, and so a return that has been travelling for weeks is visible somewhere.',
    'ফেরার পথে। এখনই কিছু করার নেই — এটি এখানে আছে যাতে বেঞ্চ জানে কী আসছে, আর সপ্তাহের পর সপ্তাহ ধরে চলা রিটার্নও কোথাও দেখা যায়।',
  ],
  'warehouseRtoRtoStation.receivedHereAndNotYet': [
    'Received here and not yet finalised. Two things hold a return up and they need different answers: items nobody has inspected, and items somebody looked at and could not decide about.',
    'এখানে গৃহীত এবং এখনও চূড়ান্ত হয়নি। দুটি জিনিস রিটার্ন আটকে রাখে এবং দুটির উত্তর আলাদা: যে আইটেম কেউ পরীক্ষা করেননি, আর যে আইটেম কেউ দেখেও সিদ্ধান্ত নিতে পারেননি।',
  ],
  'warehouseRtoRtoStation.awbNumber': ['AWB number', 'AWB নম্বর'],
  'warehouseRtoRtoStation.receiving': ['Receiving…', 'গ্রহণ হচ্ছে…'],
  'warehouseRtoRtoStation.noShipmentSelected': ['No shipment selected', 'কোনো শিপমেন্ট বাছা হয়নি'],
  'warehouseRtoRtoStation.receiveAnInboundRtoBy': [
    'Receive an inbound RTO by AWB to begin inspection.',
    'পরীক্ষা শুরু করতে AWB দিয়ে একটি ইনবাউন্ড RTO গ্রহণ করুন।',
  ],
  'warehouseRtoRtoStation.loadingShipment': ['Loading shipment…', 'শিপমেন্ট লোড হচ্ছে…'],
  'warehouseRtoRtoStation.lineInspected': ['Line inspected.', 'লাইন পরীক্ষা হয়েছে।'],
  'warehouseRtoRtoStation.finalizing': ['Finalizing…', 'চূড়ান্ত হচ্ছে…'],
  'warehouseRtoRtoStation.finalizeDisposition': ['Finalize disposition', 'নিষ্পত্তি চূড়ান্ত করুন'],
  'warehouseRtoRtoStation.scanTheReturnLabel': [
    'Scan the return label',
    'রিটার্ন লেবেল স্ক্যান করুন',
  ],
  'warehouseRtoRtoStation.finalizeThisReturn': [
    'Finalize this return?',
    'এই রিটার্ন চূড়ান্ত করবেন?',
  ],
  'warehouseRtoRtoTabs.rtoViews': ['RTO views', 'RTO ভিউ'],
  'warehouseRtoRtoTabs.atOurDoor': ['At our door', 'আমাদের দরজায়'],
  'warehouseRtoRtoTabs.stillWithTheCourier': ['Still with the courier', 'এখনও কুরিয়ারের কাছে'],
  'warehouseRtoRtoTabs.onTheBench': ['On the bench', 'বেঞ্চে আছে'],
  'warehouseRtoRtoTabs.receiveInspect': ['Receive & inspect', 'গ্রহণ ও পরীক্ষা'],
  'warehouseBinsBinsIndex.asABin': [' as a {type} bin', ' একটি {type} বিন হিসেবে'],
  'warehouseConsignmentsPage.warehouse': ['Warehouse', 'ওয়্যারহাউস'],
  'warehouseConsignmentsPage.consignments': ['Consignments', 'কনসাইনমেন্ট'],
  'warehouseConsignmentsPage.theWholeJourneyInOne': [
    'The whole journey in one place: where each consignment is, what each stop counted, and the steps the receive station has no opinion about — labelling, dispatch to India, and cancelling. Counting itself happens on the receive station.',
    'একই জায়গায় পুরো যাত্রাপথ: প্রতিটি কনসাইনমেন্ট কোথায় আছে, প্রতিটি ধাপে কী গোনা হয়েছে, এবং রিসিভ স্টেশনের যে ধাপগুলো নিয়ে কোনো মত নেই — লেবেলিং, ভারতে ডিসপ্যাচ ও বাতিল। গণনা নিজে রিসিভ স্টেশনে হয়।',
  ],
  'warehouseHandoverHandoverQueue.alreadyChecked': [
    '{scanned} already checked · ',
    '{scanned}টি আগেই যাচাই হয়েছে · ',
  ],
  'warehouseHandoverPage.handoverSkydropAdmin': [
    'Handover · Skydrop Admin',
    'হ্যান্ডওভার · Skydrop অ্যাডমিন',
  ],
  'warehouseManifestsPage.warehouse': ['Warehouse', 'ওয়্যারহাউস'],
  'warehouseManifestsPage.manifests': ['Manifests', 'ম্যানিফেস্ট'],
  'warehouseManifestsPage.aRecordOfWhichParcels': [
    'A record of which parcels went out together. Closing and courier handoff are automatic once a box is packed — nothing here needs doing unless something went wrong.',
    'কোন পার্সেল একসাথে বেরিয়েছে তার রেকর্ড। বাক্স প্যাক হলে বন্ধ করা ও কুরিয়ারকে হস্তান্তর স্বয়ংক্রিয় — কিছু ভুল না হলে এখানে কিছু করার নেই।',
  ],
  'warehousePackPage.packStation': ['Pack station', 'প্যাক স্টেশন'],
  'warehousePackPage.pullTheNextPickedShipment': [
    'Pull the next picked shipment, pack it, mark complete. It auto-attaches to a DRAFT manifest.',
    'পরের পিক করা শিপমেন্ট টানুন, প্যাক করুন, সম্পন্ন চিহ্নিত করুন। এটি স্বয়ংক্রিয়ভাবে একটি DRAFT ম্যানিফেস্টে যুক্ত হয়।',
  ],
  'warehousePage.warehouse': ['Warehouse', 'ওয়্যারহাউস'],
  'warehousePage.consignmentReceivePrintPickPack': [
    'Consignment → Receive → Print → Pick → Pack → Handover → Dispatch. RTO handled separately.',
    'কনসাইনমেন্ট → রিসিভ → ছাপা → পিক → প্যাক → হ্যান্ডওভার → ডিসপ্যাচ। RTO আলাদাভাবে সামলানো হয়।',
  ],
  'warehousePage.bins': ['Bins', 'বিন'],
  'warehousePage.layOutAislesRacksAnd': [
    'Lay out aisles, racks and shelves — and choose whether this building records where stock sits at all.',
    'আইল, র‍্যাক ও শেলফ সাজান — এবং ঠিক করুন এই বিল্ডিংয়ে স্টক কোথায় আছে তা আদৌ রেকর্ড হবে কি না।',
  ],
  'warehousePage.consignments': ['Consignments', 'কনসাইনমেন্ট'],
  'warehousePage.theJourneyWhereEachOne': [
    'The journey: where each one is, what each stop counted, and the steps counting has no opinion about — labelling, dispatch to India, cancelling.',
    'যাত্রাপথ: প্রতিটি কোথায় আছে, প্রতিটি ধাপে কী গোনা হয়েছে, এবং গণনা যে ধাপগুলো নিয়ে মত দেয় না — লেবেলিং, ভারতে ডিসপ্যাচ, বাতিল।',
  ],
  'warehousePage.receive': ['Receive', 'রিসিভ'],
  'warehousePage.whereCountingHappensClaimRecord': [
    'Where counting happens. Claim, record qty/damage, putaway, complete — this is the step that writes stock, for consignments and ordinary receipts alike.',
    'যেখানে গণনা হয়। দাবি করুন, পরিমাণ/ক্ষতি রেকর্ড করুন, শেলফে রাখুন, সম্পন্ন করুন — এই ধাপটিই স্টক লেখে, কনসাইনমেন্ট ও সাধারণ রিসিপ্ট দুটির জন্যই।',
  ],
  'warehousePage.printing': ['Printing', 'ছাপা'],
  'warehousePage.shippingLabelsThenThePicking': [
    'Shipping labels, then the picking sheet. The floor works from paper — this is where it comes from.',
    'শিপিং লেবেল, তারপর পিকিং শিট। ফ্লোর কাগজে কাজ করে — কাগজ আসে এখান থেকে।',
  ],
  'warehousePage.pack': ['Pack', 'প্যাক'],
  'warehousePage.pullNextPickedShipmentPack': [
    'Pull next picked shipment, pack the parcel, mark complete.',
    'পরের পিক করা শিপমেন্ট টানুন, পার্সেল প্যাক করুন, সম্পন্ন চিহ্নিত করুন।',
  ],
  'warehousePage.handover': ['Handover', 'হ্যান্ডওভার'],
  'warehousePage.pickups': ['Pickups', 'পিকআপ'],
  'warehousePage.pickupsSubtitle': [
    'Each Shiprocket parcel’s live pickup status, Rebook for the stuck ones, the courier wallet, and van requests.',
    'প্রতিটি Shiprocket পার্সেলের সরাসরি পিকআপ স্ট্যাটাস, আটকে থাকাগুলোর জন্য আবার বুক, কুরিয়ার ওয়ালেট এবং ভ্যানের অনুরোধ।',
  ],
  'warehousePage.scanEachParcelAsIt': [
    'Scan each parcel as it goes onto the van. The scan is the handover — the parcel dispatches there and then.',
    'প্রতিটি পার্সেল ভ্যানে ওঠার সময় স্ক্যান করুন। স্ক্যানই হ্যান্ডওভার — পার্সেল সেখানেই ডিসপ্যাচ হয়ে যায়।',
  ],
  'warehousePage.receiveReturnsInspectItemsFinalize': [
    'Receive returns, inspect items, finalize disposition (restock / write-off).',
    'রিটার্ন গ্রহণ করুন, আইটেম পরীক্ষা করুন, নিষ্পত্তি চূড়ান্ত করুন (পুনরায় স্টক / অবলোপন)।',
  ],
  'warehousePickPage.pickingANormalBatch': ['Picking a normal batch?', 'সাধারণ ব্যাচ পিক করছেন?'],
  'warehousePickPage.goToPrinting': ['Go to Printing', 'ছাপায় যান'],
  'warehousePickPage.pickStation': ['Pick station', 'পিক স্টেশন'],
  'warehousePickPage.oneParcelAtATime': [
    'One parcel at a time. The everyday path is batch picking — this is for serialised stock, which must be scanned unit by unit, and for one-off parcels.',
    'একবারে একটি পার্সেল। প্রতিদিনের পথ ব্যাচ পিকিং — এটি সিরিয়ালযুক্ত স্টকের জন্য, যা ইউনিট ধরে ধরে স্ক্যান করতে হয়, এবং একক পার্সেলের জন্য।',
  ],
  'warehousePrintingPage.printingSkydropAdmin': [
    'Printing · Skydrop Admin',
    'ছাপা · Skydrop অ্যাডমিন',
  ],
  'warehouseReceivePage.receiveStation': ['Receive station', 'রিসিভ স্টেশন'],
  'warehouseReceivePage.whereCountingHappensStartReceiving': [
    'Where counting happens. Start receiving on the warehouse floor → record each product’s qty + bin → complete to write stock. A row belonging to a consignment says which one — open that to label, dispatch or see the whole journey.',
    'যেখানে গণনা হয়। ওয়্যারহাউস ফ্লোরে গ্রহণ শুরু করুন → প্রতিটি পণ্যের পরিমাণ + বিন রেকর্ড করুন → স্টক লিখতে সম্পন্ন করুন। কনসাইনমেন্টের সারিতে বলা থাকে কোনটি — লেবেল, ডিসপ্যাচ বা পুরো যাত্রাপথ দেখতে সেটি খুলুন।',
  ],
  'warehouseRtoRtoStation.markedDecideLater': [
    '{value} marked Decide later. ',
    '{value}টি “পরে সিদ্ধান্ত” চিহ্নিত। ',
  ],
  'warehouseRtoRtoStation.lineSNotInspectedYet': [
    '{uninspectedLines} line(s) not inspected yet. ',
    '{uninspectedLines}টি লাইন এখনও পরীক্ষা হয়নি। ',
  ],
  'warehouseRtoPage.rtoStation': ['RTO station', 'RTO স্টেশন'],
  'warehouseRtoPage.receiveReturnedParcelsInspectEach': [
    'Receive returned parcels, inspect each line, finalize the disposition (restock or write-off).',
    'ফেরত আসা পার্সেল গ্রহণ করুন, প্রতিটি লাইন পরীক্ষা করুন, নিষ্পত্তি চূড়ান্ত করুন (পুনরায় স্টক বা অবলোপন)।',
  ],
  'warehouseAmendCount.editCount': ['Edit count', 'গণনা সম্পাদনা'],
  'warehouseAmendCount.editCountFor': [
    'Edit the counted quantity for {skuCode}',
    '{skuCode}-এর গণনা করা পরিমাণ সম্পাদনা করুন',
  ],
  'warehouseAmendCount.amendTheCount': ['Amend the count', 'গণনা সংশোধন করুন'],
  'warehouseAmendCount.close': ['Close', 'বন্ধ করুন'],
  'warehouseAmendCount.received': ['Received', 'গৃহীত'],
  'warehouseAmendCount.damaged': ['Damaged', 'ক্ষতিগ্রস্ত'],
  'warehouseAmendCount.wholeNumber': [
    'A whole number, 0 or more.',
    'শূন্য বা তার বেশি একটি পূর্ণ সংখ্যা।',
  ],
  'warehouseAmendCount.why': ['Why is the count changing', 'গণনা কেন বদলাচ্ছে'],
  'warehouseAmendCount.reasonHint': [
    'Required, at least {min} characters. It is recorded against the receipt.',
    'আবশ্যক, কমপক্ষে {min}টি অক্ষর। এটি রসিদে রেকর্ড হয়।',
  ],
  'warehouseAmendCount.reasonPlaceholder': [
    'e.g. recounted the carton, 10 were in a second box',
    'যেমন কার্টন আবার গুনে দেখা গেছে',
  ],
  'warehouseAmendCount.counter': ['{n} / {min} minimum', 'ন্যূনতম {min}, এখন {n}'],
  'warehouseAmendCount.cancel': ['Cancel', 'বাতিল'],
  'warehouseAmendCount.review': ['Review change', 'পরিবর্তন দেখুন'],
  'warehouseAmendCount.back': ['Back', 'ফিরে যান'],
  'warehouseAmendCount.confirmTitle': ['Confirm the new count', 'নতুন গণনা নিশ্চিত করুন'],
  'warehouseAmendCount.confirmBody': [
    'This overrides the physical count for {skuCode}: {from} becomes {to}. It is recorded with your reason.',
    'এটি {skuCode}-এর প্রকৃত গণনা বদলে দেবে: {from} থেকে {to}। আপনার কারণসহ রেকর্ড হবে।',
  ],
  'warehouseAmendCount.confirmSave': ['Confirm and save', 'নিশ্চিত করে সংরক্ষণ'],
  'warehouseAmendCount.saving': ['Saving', 'সংরক্ষণ হচ্ছে'],
  'warehouseAmendCount.saved': ['Count updated', 'গণনা হালনাগাদ হয়েছে'],
  'warehouseAmendCount.refusedRetry': ['Not saved, try again', 'সংরক্ষণ হয়নি, আবার চেষ্টা করুন'],
  'warehouseAmendCount.couldNotSave': ['The count could not be saved.', 'গণনা সংরক্ষণ করা যায়নি।'],
  'warehouseAmendCount.bankedExplain': [
    'That count has already become stock, so the correction is a stock adjustment, not an edit.',
    'ওই গণনা ইতিমধ্যে স্টকে পরিণত হয়েছে, তাই সংশোধন সম্পাদনা নয়, স্টক সমন্বয়।',
  ],
  'warehouseAmendCount.adjustStock': [
    'Adjust stock for {skuCode}',
    '{skuCode}-এর স্টক সমন্বয় করুন',
  ],

  // The pack bench's three steps (2026-11-10). Short on purpose: the
  // numeral and the icon carry the step, the words only confirm it.
  'warehousePackSteps.theThreeStepsOfPacking': [
    'The three steps of packing a box',
    'একটি বাক্স প্যাক করার তিনটি ধাপ',
    'डिब्बा पैक करने के तीन चरण',
  ],
  'warehousePackSteps.one': [
    'Scan the box label',
    'বাক্সের লেবেল স্ক্যান করুন',
    'डिब्बे का लेबल स्कैन करें',
  ],
  'warehousePackSteps.two': [
    'Scan every product',
    'প্রতিটি পণ্য স্ক্যান করুন',
    'हर सामान स्कैन करें',
  ],
  'warehousePackSteps.three': [
    'Scan the label again to close',
    'বন্ধ করতে লেবেলটি আবার স্ক্যান করুন',
    'बंद करने के लिए लेबल दोबारा स्कैन करें',
  ],
  'warehousePackPackStation.howManyPiecesAreIn': [
    'How many pieces are in the box',
    'বাক্সে কতটি পিস আছে',
    'डिब्बे में कितने टुकड़े हैं',
  ],

  // The scan sounds, shared by every warehouse bench. A muted station must
  // SAY it is muted, or the next person decides the feature is broken.
  'scanSound.soundOn': ['Sound on', 'শব্দ চালু', 'आवाज़ चालू'],
  'scanSound.soundOff': ['Sound off', 'শব্দ বন্ধ', 'आवाज़ बंद'],
  'scanSound.soundIsOn': [
    'Scan sounds are on — tap to mute this device',
    'স্ক্যানের শব্দ চালু আছে — এই ডিভাইসে বন্ধ করতে চাপ দিন',
    'स्कैन की आवाज़ चालू है — इस डिवाइस पर बंद करने के लिए दबाएं',
  ],
  'scanSound.soundIsOff': [
    'Scan sounds are muted — tap to turn them on',
    'স্ক্যানের শব্দ বন্ধ আছে — চালু করতে চাপ দিন',
    'स्कैन की आवाज़ बंद है — चालू करने के लिए दबाएं',
  ],
  // Label groups on the printing bench (Shipping labels tab).
  'warehousePrintingPrintingStation.groupsTitle': ['Label groups', 'লেবেলের গ্রুপ', 'लेबल के समूह'],
  'warehousePrintingPrintingStation.groupsInfo': [
    "Parcels waiting for a label, sorted into groups: one courier, oldest order first, up to {size} in a group. Tick the groups you want and print them as one stack. A picking batch is made for that stack in the same step, and every label carries its tag, like “PB-2026-11-000042 · 7/67”, on a thin strip along the bottom: the batch, and this label's place in it.",
    'লেবেলের অপেক্ষায় থাকা পার্সেল, গ্রুপে সাজানো: এক কুরিয়ার, সবচেয়ে পুরোনো অর্ডার আগে, এক গ্রুপে সর্বোচ্চ {size}টি। যে গ্রুপগুলো চান বেছে নিন এবং এক স্তূপে ছাপুন। একই ধাপে ওই স্তূপের জন্য একটি পিকিং ব্যাচ তৈরি হয়, আর প্রতিটি লেবেলের নিচে একটি সরু ফালিতে তার ট্যাগ থাকে, যেমন “PB-2026-11-000042 · 7/67”: ব্যাচ, এবং তাতে এই লেবেলের অবস্থান।',
    'लेबल के इंतज़ार में पार्सल, समूहों में बँटे हुए: एक कूरियर, सबसे पुराना ऑर्डर पहले, एक समूह में अधिकतम {size}। जो समूह चाहिए उन्हें चुनें और एक ढेर में छापें। उसी चरण में उस ढेर के लिए एक पिकिंग बैच बनता है, और हर लेबल पर नीचे की पतली पट्टी में उसका टैग होता है, जैसे “PB-2026-11-000042 · 7/67”: बैच, और उसमें इस लेबल की जगह।',
  ],
  'warehousePrintingPrintingStation.groupsSummary': [
    '{groups} groups · {parcels} parcels',
    '{groups}টি গ্রুপ · {parcels}টি পার্সেল',
    '{groups} समूह · {parcels} पार्सल',
  ],
  'warehousePrintingPrintingStation.groupsChosen': [
    '{groups} groups ticked · {parcels} parcels',
    '{groups}টি গ্রুপ বাছাই করা · {parcels}টি পার্সেল',
    '{groups} समूह चुने गए · {parcels} पार्सल',
  ],
  'warehousePrintingPrintingStation.groupsRefresh': ['Refresh', 'রিফ্রেশ', 'रीफ़्रेश'],
  'warehousePrintingPrintingStation.groupsSelectAll': [
    'Select all groups',
    'সব গ্রুপ বেছে নিন',
    'सभी समूह चुनें',
  ],
  'warehousePrintingPrintingStation.groupsParcelN': ['{n} parcels', '{n}টি পার্সেল', '{n} पार्सल'],
  'warehousePrintingPrintingStation.groupsParcelOne': ['1 parcel', '1টি পার্সেল', '1 पार्सल'],
  'warehousePrintingPrintingStation.groupsOldest': [
    'oldest {when}',
    'সবচেয়ে পুরোনো {when}',
    'सबसे पुराना {when}',
  ],
  'warehousePrintingPrintingStation.groupsPrintN': [
    'Print {n} labels',
    '{n}টি লেবেল ছাপুন',
    '{n} लेबल छापें',
  ],
  'warehousePrintingPrintingStation.groupsPrintOne': [
    'Print 1 label',
    '1টি লেবেল ছাপুন',
    '1 लेबल छापें',
  ],
  'warehousePrintingPrintingStation.groupsTooMany': [
    'At most {max} parcels in one print. Untick a group, or the server will refuse it.',
    'এক ছাপায় সর্বোচ্চ {max}টি পার্সেল। একটি গ্রুপ বাদ দিন, নইলে সার্ভার এটি ফিরিয়ে দেবে।',
    'एक छपाई में अधिकतम {max} पार्सल। एक समूह हटाएँ, वरना सर्वर इसे लौटा देगा।',
  ],
  'warehousePrintingPrintingStation.groupsBatchCreated': [
    'Picking batch {batchNumber} created',
    'পিকিং ব্যাচ {batchNumber} তৈরি হয়েছে',
    'पिकिंग बैच {batchNumber} बन गया',
  ],
  'warehousePrintingPrintingStation.groupsBatchCreatedBody': [
    "{n} labels across {pages} pages are in the downloaded file. Next, print this batch's picking list.",
    'ডাউনলোড হওয়া ফাইলে {pages} পাতায় {n}টি লেবেল আছে। এরপর এই ব্যাচের পিকিং লিস্ট ছাপুন।',
    'डाउनलोड हुई फ़ाइल में {pages} पेज पर {n} लेबल हैं। अब इस बैच की पिकिंग लिस्ट छापें।',
  ],
  'warehousePrintingPrintingStation.groupsAlreadyPrinted': [
    'Already printed as {batchNumber}',
    'আগেই {batchNumber} হিসেবে ছাপা হয়েছে',
    'पहले ही {batchNumber} के रूप में छप चुका है',
  ],
  'warehousePrintingPrintingStation.groupsAlreadyPrintedBody': [
    'This print had already run, so no new file was made. If a label is missing, reprint it; otherwise go on to the picking list.',
    'এই ছাপা আগেই হয়ে গিয়েছিল, তাই নতুন ফাইল তৈরি হয়নি। কোনো লেবেল না থাকলে আবার ছাপুন; নইলে পিকিং লিস্টে যান।',
    'यह छपाई पहले ही हो चुकी थी, इसलिए नई फ़ाइल नहीं बनी। कोई लेबल न हो तो दोबारा छापें; वरना पिकिंग लिस्ट पर जाएँ।',
  ],
  'warehousePrintingPrintingStation.groupsGoPickingList': [
    'Print its picking list',
    'এর পিকিং লিস্ট ছাপুন',
    'इसकी पिकिंग लिस्ट छापें',
  ],
  'warehousePrintingPrintingStation.groupsDownloadAgain': [
    'Download again',
    'আবার ডাউনলোড করুন',
    'फिर डाउनलोड करें',
  ],
  'warehousePrintingPrintingStation.groupsOpenPrint': [
    'Open the print window',
    'প্রিন্ট উইন্ডো খুলুন',
    'प्रिंट विंडो खोलें',
  ],
  'warehousePrintingPrintingStation.groupsHideResult': [
    'Hide this result',
    'এই ফলাফল লুকান',
    'यह नतीजा छिपाएँ',
  ],
  'warehousePrintingPrintingStation.groupsRefreshed': [
    'The groups are being refreshed. Tick them again.',
    'গ্রুপগুলো রিফ্রেশ হচ্ছে। আবার বেছে নিন।',
    'समूह रीफ़्रेश हो रहे हैं। फिर से चुनें।',
  ],
  'warehousePrintingPrintingStation.groupsWait': [
    'Wait for it to finish, then refresh.',
    'শেষ হওয়া পর্যন্ত অপেক্ষা করুন, তারপর রিফ্রেশ করুন।',
    'पूरा होने तक रुकें, फिर रीफ़्रेश करें।',
  ],
  'warehousePrintingPrintingStation.groupsSingle': [
    'Single parcels ({n})',
    'আলাদা পার্সেল ({n})',
    'अलग-अलग पार्सल ({n})',
  ],
  'warehousePrintingPrintingStation.groupsSingleSub': [
    'The same parcels one by one, for printing a few labels on their own.',
    'একই পার্সেল একটি একটি করে, আলাদাভাবে কয়েকটি লেবেল ছাপার জন্য।',
    'वही पार्सल एक-एक करके, कुछ लेबल अलग से छापने के लिए।',
  ],
  // Super-admin bulk pack / handover (owner, 2026-12-03; server LBL-4a).
  'warehouseBulk.selectAllWaiting': [
    'Select all waiting',
    'অপেক্ষমাণ সবগুলো বাছুন',
    'सभी प्रतीक्षारत चुनें',
  ],
  'warehouseBulk.superAdminOnly': [
    'Super admin only: pack the ticked parcels in one go.',
    'শুধু সুপার অ্যাডমিন: টিক দেওয়া পার্সেল একবারে প্যাক করুন।',
    'केवल सुपर एडमिन: टिक किए पार्सल एक बार में पैक करें।',
  ],
  'warehouseBulk.packAct': [
    'Pack without scanning',
    'স্ক্যান ছাড়া প্যাক করুন',
    'बिना स्कैन पैक करें',
  ],
  'warehouseBulk.packTitle': [
    'Pack {n} parcels without scanning?',
    '{n}টি পার্সেল স্ক্যান ছাড়া প্যাক করবেন?',
    '{n} पार्सल बिना स्कैन पैक करें?',
  ],
  'warehouseBulk.packConsequence': [
    'Each parcel is marked packed without its contents being scanned into a box, and your reason is saved on every one. Parcels on hold, parcels with serial-numbered units and parcels a packer has open on a bench right now are skipped and listed.',
    'প্রতিটি পার্সেল বক্সে পণ্য স্ক্যান ছাড়াই প্যাক হিসেবে চিহ্নিত হবে, আর আপনার কারণ প্রতিটিতে সংরক্ষিত থাকবে। হোল্ডে থাকা, সিরিয়াল নম্বরের পণ্যসহ, এবং এই মুহূর্তে কোনো বেঞ্চে খোলা পার্সেল বাদ পড়বে ও তালিকায় দেখানো হবে।',
    'हर पार्सल बिना सामान स्कैन किए पैक माना जाएगा, और आपका कारण हर एक पर सहेजा जाएगा। होल्ड वाले, सीरियल नंबर वाले सामान वाले और इसी समय किसी बेंच पर खुले पार्सल छोड़ दिए जाएंगे और सूची में दिखेंगे।',
  ],
  'warehouseBulk.packConfirm': ['Pack them', 'প্যাক করুন', 'पैक करें'],
  'warehouseBulk.reason': [
    'Why they go out unscanned',
    'কেন স্ক্যান ছাড়া যাচ্ছে',
    'बिना स्कैन क्यों जा रहे हैं',
  ],
  'warehouseBulk.reasonHint': [
    'At least 20 characters. Saved on each parcel’s record.',
    'অন্তত 20 অক্ষর। প্রতিটি পার্সেলের রেকর্ডে সংরক্ষিত হবে।',
    'कम से कम 20 अक्षर। हर पार्सल के रिकॉर्ड में सहेजा जाएगा।',
  ],
  'warehouseBulk.courierHere': ['Whose van is here?', 'কার ভ্যান এসেছে?', 'किसकी वैन आई है?'],
  'warehouseBulk.courierHint': [
    'Super admin only: only {courier} parcels can be ticked and handed over together.',
    'শুধু সুপার অ্যাডমিন: শুধু {courier}-এর পার্সেল টিক দিয়ে একসাথে হস্তান্তর করা যাবে।',
    'केवल सुपर एडमिन: केवल {courier} के पार्सल टिक करके एक साथ सौंपे जा सकते हैं।',
  ],
  'warehouseBulk.courier': ['Courier', 'কুরিয়ার', 'कूरियर'],
  'warehouseBulk.handAct': [
    'Hand over to {courier}',
    '{courier}-কে হস্তান্তর করুন',
    '{courier} को सौंपें',
  ],
  'warehouseBulk.handTitle': [
    'Hand {n} parcels to {courier}?',
    '{n}টি পার্সেল {courier}-কে হস্তান্তর করবেন?',
    '{n} पार्सल {courier} को सौंपें?',
  ],
  'warehouseBulk.handConsequence': [
    'Each parcel is recorded as handed to the courier, as if its label had been scanned at the door. Parcels on hold, not packed yet or already handed over are skipped and listed.',
    'প্রতিটি পার্সেল কুরিয়ারকে হস্তান্তর হিসেবে রেকর্ড হবে, যেন দরজায় লেবেল স্ক্যান করা হয়েছে। হোল্ডে থাকা, এখনো প্যাক না হওয়া বা আগেই হস্তান্তর হওয়া পার্সেল বাদ পড়বে ও তালিকায় দেখানো হবে।',
    'हर पार्सल कूरियर को सौंपा हुआ दर्ज होगा, जैसे दरवाज़े पर उसका लेबल स्कैन हुआ हो। होल्ड वाले, अभी पैक न हुए या पहले से सौंपे गए पार्सल छोड़ दिए जाएंगे और सूची में दिखेंगे।',
  ],
  'warehouseBulk.handConfirm': ['Hand them over', 'হস্তান্তর করুন', 'सौंप दें'],
});
