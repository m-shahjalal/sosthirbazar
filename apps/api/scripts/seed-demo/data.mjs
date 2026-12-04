// Demo catalog for `pnpm --filter @bagdad/api seed:demo`. Prices are taka (the seed converts to poisha). Names and
// descriptions are written for this project; they are not copied from any retailer. Products have a single (Bangla) name
// in the data model, so the English name is stored in the storefront SEO title and keywords (it also feeds search).

export const topCategories = [
  { id: "cat-veg", bn: "তাজা সবজি ও ফল", en: "Fresh vegetables & fruits", slug: "vegetables-fruits", cover: "cov-veg", sort: 0, dBn: "প্রতিদিনের তাজা শাকসবজি, মৌসুমি ফল ও শাক।", dEn: "Daily fresh vegetables, seasonal fruits and greens." },
  { id: "cat-rice", bn: "চাল ও ডাল", en: "Rice, lentils & flour", slug: "rice-lentils", cover: "cov-rice", sort: 1, dBn: "চাল, ডাল, আটা ও ময়দা - মাসের বাজারের মূল জিনিস।", dEn: "Rice, lentils, atta and flour for the monthly basket." },
  { id: "cat-dairy", bn: "দুধ ও ডিম", en: "Dairy & eggs", slug: "dairy-eggs", cover: "cov-dairy", sort: 2, dBn: "দুধ, দই, ডিম, মাখন ও ঘি।", dEn: "Milk, yogurt, eggs, butter and ghee." },
  { id: "cat-fish", bn: "মাছ ও মাংস", en: "Fish & meat", slug: "fish-meat", cover: "cov-fish", sort: 3, dBn: "বাছাই করা মাছ ও মাংস, পরিষ্কার করে কাটা।", dEn: "Selected fish and meat, cleaned and cut." },
  { id: "cat-oil", bn: "তেল ও মসলা", en: "Oil, spices & staples", slug: "oil-spices", cover: "cov-oil", sort: 4, dBn: "রান্নার তেল, মসলা, চিনি ও লবণ।", dEn: "Cooking oil, spices, sugar and salt." },
  { id: "cat-bev", bn: "চা ও পানীয়", en: "Tea & beverages", slug: "beverages", cover: "cov-bev", sort: 5, dBn: "চা, কফি, জুস, পানি ও মধু।", dEn: "Tea, coffee, juice, water and honey." },
  { id: "cat-bak", bn: "বেকারি ও স্ন্যাকস", en: "Bakery & snacks", slug: "bakery-snacks", cover: "cov-bak", sort: 6, dBn: "পাউরুটি, বিস্কুট, স্ন্যাকস ও নুডলস।", dEn: "Bread, biscuits, snacks and noodles." },
  { id: "cat-house", bn: "ঘর ও ব্যক্তিগত যত্ন", en: "Household & personal care", slug: "household-care", cover: "cov-house", sort: 7, dBn: "পরিষ্কারের সামগ্রী ও ব্যক্তিগত যত্নের পণ্য।", dEn: "Cleaning supplies and personal care." },
]

export const subCategories = [
  ["demo-veg-fresh", "cat-veg", "শাকসবজি", "Vegetables", "vegetables"],
  ["demo-veg-fruit", "cat-veg", "ফল", "Fruits", "fruits"],
  ["demo-veg-leaf", "cat-veg", "শাক ও পাতা", "Leafy greens", "leafy-greens"],
  ["demo-rice-rice", "cat-rice", "চাল", "Rice", "rice"],
  ["demo-rice-dal", "cat-rice", "ডাল", "Lentils", "lentils"],
  ["demo-rice-flour", "cat-rice", "আটা, ময়দা ও সুজি", "Flour & semolina", "flour"],
  ["demo-dairy-milk", "cat-dairy", "দুধ ও দই", "Milk & yogurt", "milk-yogurt"],
  ["demo-dairy-egg", "cat-dairy", "ডিম", "Eggs", "eggs"],
  ["demo-dairy-butter", "cat-dairy", "মাখন ও পনির", "Butter & cheese", "butter-cheese"],
  ["demo-fish-fish", "cat-fish", "মাছ", "Fish", "fish"],
  ["demo-fish-meat", "cat-fish", "মাংস", "Meat", "meat"],
  ["demo-oil-oil", "cat-oil", "রান্নার তেল", "Cooking oil", "cooking-oil"],
  ["demo-oil-spice", "cat-oil", "মসলা", "Spices", "spices"],
  ["demo-oil-staple", "cat-oil", "চিনি, লবণ ও গুড়", "Sugar, salt & jaggery", "sugar-salt"],
  ["demo-bev-tea", "cat-bev", "চা ও কফি", "Tea & coffee", "tea-coffee"],
  ["demo-bev-juice", "cat-bev", "জুস ও পানি", "Juice & water", "juice-water"],
  ["demo-bak-bread", "cat-bak", "পাউরুটি ও বান", "Bread & buns", "bread-buns"],
  ["demo-bak-snack", "cat-bak", "বিস্কুট ও স্ন্যাকস", "Biscuits & snacks", "biscuits-snacks"],
  ["demo-bak-noodle", "cat-bak", "নুডলস ও সেমাই", "Noodles & vermicelli", "noodles"],
  ["demo-house-clean", "cat-house", "পরিষ্কার সামগ্রী", "Cleaning", "cleaning"],
  ["demo-house-care", "cat-house", "ব্যক্তিগত যত্ন", "Personal care", "personal-care"],
]

// v: [unit, quantity, price, compareAt|null, stock]
const kg = "unit-kg", g = "unit-g", l = "unit-litre", ml = "unit-ml", pc = "unit-piece", pk = "unit-pack"

export const products = [
  // vegetables
  { k: "cauliflower", c: "demo-veg-fresh", bn: "ফুলকপি", en: "Cauliflower", img: "cauliflower", d: "ভরা মৌসুমের সতেজ ফুলকপি, ঝরঝরে ও সাদা।", p: 1, v: [[pc, 1, 45, 55, 60]] },
  { k: "eggplant", c: "demo-veg-fresh", bn: "বেগুন (লম্বা)", en: "Eggplant (long)", img: "eggplant", d: "ভর্তা, ভাজি ও তরকারির জন্য কচি লম্বা বেগুন।", p: 1, v: [[kg, 1, 80, null, 70]] },
  { k: "green-chilli", c: "demo-veg-fresh", bn: "ঝাল মরিচ", en: "Hot chilli", img: "chilli", d: "ঝাল ও সুগন্ধি তাজা মরিচ।", p: 1, v: [[g, 250, 40, null, 90], [kg, 1, 140, 160, 40]] },
  { k: "carrot", c: "demo-veg-fresh", bn: "গাজর", en: "Carrot", img: "carrot", d: "মিষ্টি ও কুড়কুড়ে গাজর, সালাদ ও রান্নায়।", p: 1, v: [[kg, 1, 90, 110, 55]] },
  { k: "cucumber", c: "demo-veg-fresh", bn: "শসা", en: "Cucumber", img: "cucumber", d: "কচি ও রসালো শসা।", p: 1, v: [[kg, 1, 70, null, 65]] },
  // fruits
  { k: "banana", c: "demo-veg-fruit", bn: "সাগর কলা", en: "Sagar banana", img: "banana", d: "মিষ্টি ও নরম পাকা সাগর কলা, এক ডজন।", p: 1, f: 1, v: [[pc, 12, 90, 110, 80]] },
  { k: "apple", c: "demo-veg-fruit", bn: "ফুজি আপেল", en: "Fuji apple", img: "apple", d: "রসালো ও মচমচে আপেল।", v: [[kg, 1, 320, 380, 45]] },
  { k: "mango", c: "demo-veg-fruit", bn: "হিমসাগর আম", en: "Himsagar mango", img: "mango", d: "সুগন্ধি ও মিষ্টি হিমসাগর আম।", p: 1, f: 1, v: [[kg, 1, 160, 200, 8]] },
  { k: "papaya", c: "demo-veg-fruit", bn: "পাকা পেঁপে", en: "Ripe papaya", img: "papaya", d: "মিষ্টি ও নরম পাকা পেঁপে।", p: 1, v: [[kg, 1, 60, null, 35]] },
  // greens
  { k: "spinach", c: "demo-veg-leaf", bn: "পালংশাক", en: "Spinach", img: "spinach", d: "ধুয়ে নেওয়া সতেজ পালংশাক।", p: 1, o: 1, v: [[g, 500, 30, null, 50]] },
  { k: "red-amaranth", c: "demo-veg-leaf", bn: "লাল শাক", en: "Red amaranth", img: "amaranth", d: "কচি লাল শাক, আঁটি বাঁধা।", p: 1, o: 1, v: [[g, 500, 25, null, 40]] },
  { k: "coriander-leaf", c: "demo-veg-leaf", bn: "ধনেপাতা", en: "Coriander leaves", img: "coriander", d: "সুগন্ধি তাজা ধনেপাতা।", p: 1, v: [[g, 100, 20, null, 75]] },
  // rice
  { k: "nazirshail", c: "demo-rice-rice", bn: "নাজিরশাইল চাল", en: "Nazirshail rice", img: "rice", d: "সরু ও সুগন্ধি নাজিরশাইল চাল, প্রতিদিনের ভাতের জন্য।", f: 1, v: [[kg, 5, 450, 500, 120], [kg, 25, 2150, 2400, 30]] },
  { k: "basmati", c: "demo-rice-rice", bn: "বাসমতি চাল", en: "Basmati rice", img: "basmati", d: "লম্বা দানার সুগন্ধি বাসমতি চাল, বিরিয়ানি ও পোলাওয়ে।", v: [[kg, 1, 220, 250, 60]] },
  { k: "paijam", c: "demo-rice-rice", bn: "পাইজাম চাল", en: "Paijam rice", img: "rice", d: "সাশ্রয়ী দামের মোটা ও পুষ্টিকর পাইজাম চাল।", v: [[kg, 5, 340, null, 90]] },
  { k: "moong-dal", c: "demo-rice-dal", bn: "মুগ ডাল", en: "Moong dal", img: "moong", d: "খিচুড়ি ও ডালের জন্য বাছাই করা মুগ ডাল।", v: [[kg, 1, 160, 175, 85]] },
  { k: "chola-dal", c: "demo-rice-dal", bn: "ছোলার ডাল", en: "Chana dal", img: "chana", d: "ডালপুরি ও ঘন ডালের জন্য ছোলার ডাল।", v: [[kg, 1, 130, null, 70]] },
  { k: "motor-dal", c: "demo-rice-dal", bn: "মটর ডাল", en: "Pea dal", img: "peadal", d: "ভাজা ও ডালের জন্য মটর ডাল।", v: [[kg, 1, 110, null, 4]] },
  { k: "khesari-dal", c: "demo-rice-dal", bn: "খেসারি ডাল", en: "Khesari dal", img: "khesari", d: "গ্রামবাংলার প্রিয় খেসারি ডাল।", v: [[kg, 1, 100, null, 55]] },
  { k: "atta", c: "demo-rice-flour", bn: "আটা", en: "Whole wheat atta", img: "atta", d: "রুটি ও পরোটার জন্য মিহি আটা।", f: 1, v: [[kg, 2, 95, 110, 150]] },
  { k: "maida", c: "demo-rice-flour", bn: "ময়দা", en: "Maida (refined flour)", img: "maida", d: "লুচি, কেক ও পিঠার জন্য ময়দা।", v: [[kg, 1, 70, null, 100]] },
  { k: "suji", c: "demo-rice-flour", bn: "সুজি", en: "Semolina", img: "semolina", d: "হালুয়া ও নাস্তার জন্য সুজি।", v: [[g, 500, 55, 65, 80]] },
  // dairy
  { k: "uht-milk", c: "demo-dairy-milk", bn: "ইউএইচটি দুধ", en: "UHT milk", img: "milk", d: "দীর্ঘদিন সংরক্ষণযোগ্য পূর্ণ ননীযুক্ত দুধ।", f: 1, v: [[l, 1, 120, 130, 140]] },
  { k: "milk-powder", c: "demo-dairy-milk", bn: "গুঁড়া দুধ", en: "Full cream milk powder", img: "milkpowder", d: "চা, কফি ও মিষ্টির জন্য ফুল ক্রিম গুঁড়া দুধ।", v: [[g, 400, 560, 620, 50]] },
  { k: "dahi", c: "demo-dairy-milk", bn: "টক দই", en: "Plain yogurt (dahi)", img: "yogurt", d: "ঘন ও টক-মিষ্টি দই।", p: 1, v: [[g, 500, 90, 100, 45]] },
  { k: "duck-eggs", c: "demo-dairy-egg", bn: "হাঁসের ডিম", en: "Duck eggs", img: "duckeggs", d: "বড় আকারের হাঁসের ডিম, এক ডজন।", p: 1, v: [[pc, 12, 240, null, 40]] },
  { k: "deshi-eggs", c: "demo-dairy-egg", bn: "দেশি মুরগির ডিম", en: "Deshi chicken eggs", img: "eggs", d: "দেশি মুরগির ডিম, এক ডজন।", p: 1, f: 1, v: [[pc, 12, 260, 290, 60]] },
  { k: "butter", c: "demo-dairy-butter", bn: "মাখন", en: "Butter", img: "butter", d: "রুটি ও রান্নায় সুস্বাদু মাখন।", p: 1, v: [[g, 200, 180, 200, 40]] },
  { k: "cheese", c: "demo-dairy-butter", bn: "প্রসেসড চিজ কিউব", en: "Processed cheese cubes", img: "cheese", d: "স্যান্ডউইচ ও নাস্তার জন্য চিজ কিউব।", p: 1, v: [[g, 200, 250, 280, 30]] },
  // fish and meat
  { k: "hilsa", c: "demo-fish-fish", bn: "ইলিশ মাছ (মাঝারি)", en: "Hilsa fish (medium)", img: "hilsa", d: "পদ্মার স্বাদের মাঝারি আকারের ইলিশ, পরিষ্কার করে কাটা।", p: 1, f: 1, v: [[kg, 1, 1800, 2000, 0]] },
  { k: "prawn", c: "demo-fish-fish", bn: "বাগদা চিংড়ি", en: "Bagda prawn", img: "prawn", d: "মাঝারি আকারের বাগদা চিংড়ি, খোসা ছাড়ানো নয়।", p: 1, v: [[kg, 1, 1100, 1250, 18]] },
  { k: "tilapia", c: "demo-fish-fish", bn: "তেলাপিয়া মাছ", en: "Tilapia fish", img: "tilapia", d: "ভাজা ও ঝোলের জন্য পরিষ্কার তেলাপিয়া।", p: 1, v: [[kg, 1, 280, 320, 40]] },
  { k: "pangas", c: "demo-fish-fish", bn: "পাঙ্গাস মাছ", en: "Pangas fish", img: "pangas", d: "কাঁটা কম, সাশ্রয়ী পাঙ্গাস মাছ।", p: 1, v: [[kg, 1, 220, null, 35]] },
  { k: "beef", c: "demo-fish-meat", bn: "গরুর মাংস (হাড়সহ)", en: "Beef (with bone)", img: "beef", d: "তাজা গরুর মাংস, কাটা ও পরিষ্কার।", p: 1, f: 1, v: [[kg, 1, 780, 820, 25]] },
  { k: "mutton", c: "demo-fish-meat", bn: "খাসির মাংস", en: "Mutton", img: "mutton", d: "কোমল ও সুস্বাদু খাসির মাংস।", p: 1, v: [[kg, 1, 1200, 1300, 15]] },
  { k: "deshi-chicken", c: "demo-fish-meat", bn: "দেশি মুরগি", en: "Deshi chicken", img: "chicken", d: "স্বাদে ভরপুর দেশি মুরগি, পরিষ্কার করে কাটা।", p: 1, v: [[kg, 1, 650, null, 20]] },
  // oil and spices
  { k: "rice-bran-oil", c: "demo-oil-oil", bn: "রাইস ব্র্যান তেল", en: "Rice bran oil", img: "soybeanoil", d: "হালকা স্বাদের স্বাস্থ্যসম্মত রান্নার তেল।", v: [[l, 1, 190, 210, 80], [l, 5, 950, 1050, 25]] },
  { k: "sunflower-oil", c: "demo-oil-oil", bn: "সানফ্লাওয়ার তেল", en: "Sunflower oil", img: "sunflower", d: "ভাজা ও রান্নার জন্য পরিশোধিত সূর্যমুখী তেল।", v: [[l, 1, 260, null, 40]] },
  { k: "cumin-powder", c: "demo-oil-spice", bn: "জিরা গুঁড়া", en: "Cumin powder", img: "cumin", d: "সুগন্ধি খাঁটি জিরা গুঁড়া।", v: [[g, 100, 110, 125, 60]] },
  { k: "coriander-powder", c: "demo-oil-spice", bn: "ধনিয়া গুঁড়া", en: "Coriander powder", img: "corianderpowder", d: "রান্নার স্বাদ বাড়ায় ধনিয়া গুঁড়া।", v: [[g, 200, 75, null, 70]] },
  { k: "garam-masala", c: "demo-oil-spice", bn: "গরম মসলা", en: "Garam masala", img: "garam", d: "দারুচিনি, এলাচ ও লবঙ্গের মিশ্রণ।", f: 1, v: [[g, 50, 90, 100, 55]] },
  { k: "dry-chilli", c: "demo-oil-spice", bn: "শুকনা মরিচ", en: "Dried red chilli", img: "drychilli", d: "ঝাল ও লালচে রঙের শুকনা মরিচ।", v: [[g, 200, 120, null, 45]] },
  { k: "garlic", c: "demo-oil-spice", bn: "রসুন", en: "Garlic", img: "garlic", d: "ঝাঁঝালো দেশি রসুন।", v: [[kg, 1, 220, 250, 50]] },
  { k: "sugar", c: "demo-oil-staple", bn: "সাদা চিনি", en: "White sugar", img: "sugar", d: "পরিশোধিত সাদা চিনি।", f: 1, v: [[kg, 1, 135, 145, 200]] },
  { k: "salt", c: "demo-oil-staple", bn: "আয়োডিনযুক্ত লবণ", en: "Iodised salt", img: "salt", d: "প্রতিদিনের রান্নার আয়োডিনযুক্ত লবণ।", v: [[kg, 1, 45, null, 220]] },
  { k: "jaggery", c: "demo-oil-staple", bn: "খেজুরের গুড়", en: "Date palm jaggery", img: "jaggery", d: "শীতের স্বাদ, খাঁটি খেজুরের গুড়।", o: 1, v: [[kg, 1, 180, 210, 30]] },
  // beverages
  { k: "instant-coffee", c: "demo-bev-tea", bn: "ইনস্ট্যান্ট কফি", en: "Instant coffee", img: "coffee", d: "গরম বা ঠান্ডা কফির জন্য ইনস্ট্যান্ট কফি।", v: [[g, 100, 450, 500, 35]] },
  { k: "green-tea", c: "demo-bev-tea", bn: "গ্রিন টি ব্যাগ", en: "Green tea bags", img: "greentea", d: "২৫টি টি ব্যাগের প্যাক।", v: [[pk, 1, 190, 220, 50]] },
  { k: "loose-tea", c: "demo-bev-tea", bn: "দানাদার চা", en: "Granulated tea", img: "tea", d: "কড়া লিকারের জন্য দানাদার চা।", f: 1, v: [[g, 400, 210, 230, 90]] },
  { k: "mineral-water", c: "demo-bev-juice", bn: "মিনারেল ওয়াটার", en: "Mineral water", img: "water", d: "বিশুদ্ধ পানীয় জল।", v: [[l, 1.5, 25, null, 300]] },
  { k: "orange-juice", c: "demo-bev-juice", bn: "কমলার জুস", en: "Orange juice", img: "orangejuice", d: "কোনো যোগ করা চিনি ছাড়া কমলার জুস।", v: [[l, 1, 150, 170, 40]] },
  { k: "mixed-juice", c: "demo-bev-juice", bn: "মিক্সড ফ্রুট জুস", en: "Mixed fruit juice", img: "mangojuice", d: "মৌসুমি ফলের ঠান্ডা মিশ্র জুস।", v: [[ml, 250, 35, null, 120]] },
  // bakery
  { k: "brown-bread", c: "demo-bak-bread", bn: "ব্রাউন ব্রেড", en: "Brown bread", img: "brownbread", d: "আটার তৈরি পুষ্টিকর ব্রাউন ব্রেড।", p: 1, v: [[pk, 1, 90, null, 30]] },
  { k: "bun", c: "demo-bak-bread", bn: "বান রুটি", en: "Bread buns", img: "bun", d: "নরম বান রুটি, ৬টির প্যাক।", p: 1, v: [[pk, 6, 60, null, 40]] },
  { k: "toast", c: "demo-bak-bread", bn: "টোস্ট ব্রেড", en: "Toast bread", img: "rusk", d: "নাস্তায় নরম টোস্ট ব্রেড।", v: [[g, 200, 70, null, 60]] },
  { k: "cream-biscuit", c: "demo-bak-snack", bn: "ক্রিম বিস্কুট", en: "Cream biscuits", img: "biscuit", d: "ভ্যানিলা ক্রিমের মজাদার বিস্কুট।", v: [[pk, 1, 40, null, 150]] },
  { k: "chanachur", c: "demo-bak-snack", bn: "ঝাল চানাচুর", en: "Spicy chanachur", img: "chanachur", d: "মুড়ি-চানাচুরের ঝাল মিশ্রণ।", v: [[g, 200, 70, 80, 85]] },
  { k: "potato-chips", c: "demo-bak-snack", bn: "আলুর চিপস", en: "Potato chips", img: "chips", d: "মচমচে লবণ-মরিচ চিপস।", v: [[g, 60, 50, 60, 100]] },
  { k: "dates", c: "demo-bak-snack", bn: "সৌদি খেজুর", en: "Saudi dates", img: "dates", d: "নরম ও মিষ্টি খেজুর, ইফতার ও ঈদের জন্য।", f: 1, v: [[g, 500, 450, 520, 70]] },
  { k: "noodles", c: "demo-bak-noodle", bn: "ইনস্ট্যান্ট নুডলস (মসলা)", en: "Instant noodles (masala)", img: "noodles", d: "দুই মিনিটের মসলা নুডলস, ৪টির প্যাক।", v: [[pk, 4, 70, 80, 120]] },
  { k: "spaghetti", c: "demo-bak-noodle", bn: "স্প্যাগেটি", en: "Spaghetti", img: "spaghetti", d: "ডুরাম গমের স্প্যাগেটি।", v: [[g, 400, 95, 110, 50]] },
  { k: "semai", c: "demo-bak-noodle", bn: "লাচ্ছা সেমাই", en: "Lachcha semai", img: "vermicelli", d: "ঈদের জর্দা ও পায়েসের জন্য লাচ্ছা সেমাই।", f: 1, v: [[g, 200, 45, 55, 160]] },
  // household
  { k: "detergent", c: "demo-house-clean", bn: "ডিটারজেন্ট পাউডার", en: "Detergent powder", img: "detergent", d: "কাপড় ধোয়ার শক্তিশালী পাউডার।", v: [[kg, 1, 180, 200, 70]] },
  { k: "dishwash", c: "demo-house-clean", bn: "ডিশ ওয়াশ লিকুইড", en: "Dishwashing liquid", img: "dishwash", d: "লেবুর ঘ্রাণের থালা-বাসন পরিষ্কারক।", v: [[ml, 500, 130, 150, 60]] },
  { k: "bath-soap", c: "demo-house-care", bn: "গোসলের সাবান", en: "Bath soap", img: "soap", d: "কোমল ও সুগন্ধি সাবান, ৪টির প্যাক।", v: [[pk, 4, 150, 170, 80]] },
  { k: "shampoo", c: "demo-house-care", bn: "শ্যাম্পু", en: "Shampoo", img: "shampoo", d: "প্রতিদিনের ব্যবহারের মৃদু শ্যাম্পু।", v: [[ml, 340, 300, 340, 45]] },
  { k: "toothpaste", c: "demo-house-care", bn: "টুথপেস্ট", en: "Toothpaste", img: "toothpaste", d: "ফ্লোরাইডযুক্ত টুথপেস্ট।", v: [[g, 150, 120, 135, 90]] },
  { k: "handwash", c: "demo-house-care", bn: "হ্যান্ড ওয়াশ", en: "Hand wash", img: "handwash", d: "জীবাণুমুক্ত রাখে, হাত রাখে কোমল।", v: [[ml, 250, 99, 120, 75]] },
]

// Images for the products that already exist in the local database (prod-1 .. prod-18), which have none.
export const existingProductImages = {
  "prod-1": "tomato", "prod-2": "potato", "prod-3": "onion", "prod-4": "orange", "prod-5": "rice", "prod-6": "basmati",
  "prod-7": "masoor", "prod-8": "milk", "prod-9": "eggs", "prod-10": "ghee", "prod-11": "rui", "prod-12": "chicken",
  "prod-13": "soybeanoil", "prod-14": "mustardoil", "prod-15": "turmeric", "prod-16": "tea", "prod-17": "honey", "prod-18": "bread",
}

// Manual collections. `members` are product keys (demo) or existing product ids.
export const collectionDefs = [
  { slug: "eid-offers", bn: "ঈদ অফার", en: "Eid offers", dBn: "ঈদের আনন্দে সেমাই, চিনি, ঘি ও মাংসে সেরা দাম", dEn: "Best prices on semai, sugar, ghee and meat for Eid", sort: 0,
    members: ["semai", "sugar", "dates", "prod-10", "milk-powder", "garam-masala", "mutton", "beef", "basmati", "prod-6", "prod-13", "cheese"] },
  { slug: "best-sellers", bn: "বেস্ট সেলার", en: "Best sellers", dBn: "সবার পছন্দের পণ্য, যা বারবার কেনা হয়", dEn: "Everyone's favourites, bought again and again", sort: 1,
    members: ["prod-5", "nazirshail", "prod-9", "uht-milk", "atta", "prod-3", "prod-2", "prod-1", "loose-tea", "salt", "noodles", "prod-8"] },
  { slug: "fresh-today", bn: "আজকের তাজা", en: "Fresh today", dBn: "সকালে সংগ্রহ, দুপুরের আগে আপনার দরজায়", dEn: "Picked this morning, at your door by noon", sort: 2,
    members: ["cauliflower", "eggplant", "green-chilli", "carrot", "banana", "mango", "spinach", "red-amaranth", "coriander-leaf", "tilapia", "prawn", "deshi-chicken"] },
  { slug: "hot-deals", bn: "সেরা ডিল", en: "Hot deals", dBn: "সীমিত সময়ের ছাড়, যতদিন মজুত থাকে", dEn: "Limited-time discounts while stock lasts", sort: 3,
    members: ["rice-bran-oil", "milk-powder", "instant-coffee", "green-tea", "shampoo", "detergent", "potato-chips", "orange-juice", "jaggery", "bath-soap", "handwash", "spaghetti"] },
]
