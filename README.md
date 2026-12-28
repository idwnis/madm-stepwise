<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/banner-dark.png" />
  <img src="docs/banner-light.png" width="900" alt="Stepwise: decision analysis, step by step (MADM and MODM)" />
</picture>

# تصمیم‌گیری چندشاخصه، گام‌به‌گام
### MADM Stepwise — a step-by-step solver for multi-attribute (MADM) and multi-objective (MODM) decision making

حل تشریحی TOPSIS، AHP، SAW، ELECTRE و روش‌های دیگر، و در بخش چندهدفه: محدودیت ε، وزن‌دهی، اولویت مطلق، معیار جامع و برنامه‌ریزی آرمانی؛ با فرمول، جدول سیمپلکس و توضیح هر مرحله
<br />
Step-by-step TOPSIS, AHP, SAW, ELECTRE and more, plus ε-constraint, weighting, lexicographic, global criterion and goal programming, with every formula, simplex tableau and explanation

<br />

[![Live app](https://img.shields.io/badge/%D9%86%D8%B3%D8%AE%D9%87%E2%80%8C%DB%8C_%D8%A2%D9%86%D9%84%D8%A7%DB%8C%D9%86-Live_app-14213d?style=flat-square)](https://idwnis.github.io/madm-stepwise/)
[![Deploy](https://img.shields.io/github/actions/workflow/status/idwnis/madm-stepwise/deploy.yml?branch=main&style=flat-square&label=deploy&labelColor=14213d)](https://github.com/idwnis/madm-stepwise/actions/workflows/deploy.yml)

![React](https://img.shields.io/badge/React_19-14213d?style=flat-square&logo=react&logoColor=f4efe6)
![TypeScript](https://img.shields.io/badge/TypeScript-14213d?style=flat-square&logo=typescript&logoColor=f4efe6)
![Vite](https://img.shields.io/badge/Vite-14213d?style=flat-square&logo=vite&logoColor=f4efe6)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS_4-14213d?style=flat-square&logo=tailwindcss&logoColor=f4efe6)
[![License: MIT](https://img.shields.io/badge/license-MIT-7a1f2b?style=flat-square)](LICENSE)
![Languages](https://img.shields.io/badge/lang-%D9%81%D8%A7%D8%B1%D8%B3%DB%8C_%7C_English-b08d57?style=flat-square)

**[فارسی](#فارسی)** · **[English](#english)**

<br />

<img src="docs/solution.png" alt="The solution tab: the best alternative and the result of three methods" width="900" />

</div>

---

<div dir="rtl" align="right">

<a id="فارسی"></a>

## درباره‌ی پروژه

**تصمیم‌گیری چندشاخصه، گام‌به‌گام** یک برنامه‌ی تحت وب و دوزبانه (فارسی و انگلیسی) است که مسائل تصمیم‌گیری چندشاخصه (MADM) را حل می‌کند و **همه‌ی مراحل محاسبه** را نشان می‌دهد: فرمول، فرمول با اعداد مسئله‌ی شما، جدول‌های میانی، قاعده‌ی تصمیم و یک توضیح ساده. همه‌ی این متن‌ها از خودِ محاسبه ساخته می‌شوند؛ بنابراین توضیح و عدد هیچ‌وقت با هم ناسازگار نیستند.

برنامه یک بخش دوم هم دارد: **تصمیم‌گیری چندهدفه (MODM)**، با همان شیوه‌ی نمایش گام‌به‌گام (جدول‌های سیمپلکس، نمودار ناحیه و درخت شاخه و کران). با کلید «MADM / MODM» در سرصفحه میان دو بخش جابه‌جا می‌شوید.

منبع اصلی: منصور مومنی، **«مباحث نوین تحقیق در عملیات»**، فصل اول: تصمیم‌گیری چندشاخصه و فصل دوم: تصمیم‌گیری چندهدفه.

🔗 **نسخه‌ی آنلاین:** [idwnis.github.io/madm-stepwise](https://idwnis.github.io/madm-stepwise/) — رایگان، روی رایانه و موبایل، حتی بدون اینترنت.

## امکانات

| بخش | توضیح |
|---|---|
| **ویرایشگر مسئله** | گزینه‌ها و شاخص‌ها (کمّی یا کیفی، مثبت یا منفی، با واحد)، ماتریس با ورود از صفحه‌کلید و چسباندن از اکسل، مقیاس دوقطبی ۱۱ نقطه‌ای کتاب یا رنج امتیاز دلخواه (۱ تا ۵، ۱ تا ۱۰۰، …) برای شاخص‌های کیفی، بازگشت و ازنو، ذخیره‌ی خودکار در مرورگر |
| **وزن‌دهی** | ورود مستقیم، آنتروپی شانون (با λ ذهنی اختیاری)، AHP (تقریبی یا بردار ویژه‌ی دقیق، با بررسی سازگاری)، AHP گروهی (میانگین هندسی وزنی)، کمترین مجذورات وزنی و LINMAP |
| **رتبه‌بندی** | SAW، TOPSIS، ELECTRE، AHP (با زیرشاخص و AHP اصلاح‌شده برای جلوگیری از برگشت رتبه) و ANP (ابرماتریس)، با هر روش بی‌مقیاس‌سازی |
| **وقتی روش‌ها هم‌نظر نیستند** | میانگین رتبه، بُردا، کُپلند و ترتیب جزئی (نمودار هاسه) |
| **حساسیت به اوزان** | تغییر یک وزن و دیدن اثر آن بر بهترین گزینه؛ بازه‌ی پایدار هر وزن |
| **استواری نتیجه** | شبیه‌سازی مونت‌کارلو روی همه‌ی وزن‌ها (±۱۰، ۲۵ یا ۵۰ درصد) و آزمون برگشت رتبه |
| **مشاور روش** | با چهار پرسش، روش وزن‌دهی و رتبه‌بندی مناسب را همراه با دلیل پیشنهاد می‌دهد |
| **کمک AHP** | برای ماتریس ناسازگار (IR > 0.1)، کوچک‌ترین تغییر قضاوتی که آن را سازگار می‌کند، با یک کلیک |
| **راه‌حل تشریحی** | کارت‌های شماره‌دار با فرمول‌های KaTeX، جدول‌های برجسته، «ایده‌ی روش» و نمودار امتیاز |
| **گزارش تصمیم** | پیشنهاد نهایی، داده‌ها، وزن‌ها، رتبه‌ها و استواری در یک نگاه |
| **ورود از اکسل** | فایل نمونه با راهنما، برگه‌ی خالی و یک مثال پرشده برای هر دو بخش MADM و MODM؛ اگر خانه‌ای اشتباه باشد، برنامه نشانی همان خانه را می‌گوید |
| **خروجی PDF، Word و Excel** | گزارش خلاصه یا کامل با همه‌ی مراحل حل: PDF در قطع A4، Word با فرمول‌های قابل ویرایش، و اکسل با عددهای واقعی که دوباره در برنامه باز می‌شود |
| **ذخیره و اشتراک** | ذخیره و بازکردن فایل مسئله، یا کپی پیوندی که همان مسئله را باز می‌کند |
| **تصمیم‌گیری چندهدفه (MODM)** | ویرایشگر مدل با چند تابع هدف، محدودیت سیستمی و آرمان؛ متغیر صحیح با شاخه و کران؛ حل دقیق با کسرهای گویا؛ زبانه‌های مدل، آرمان‌ها، روش و راه‌حل؛ راهنمای سریع چهارگامی مانند بخش چندشاخصه |
| **روش‌های MODM** | محدودیت ε، وزن‌دهی (با بی‌مقیاس‌سازی اختیاری)، اولویت مطلق، معیار جامع (p برابر ۱ یا ۲) و برنامه‌ریزی آرمانی با اولویت‌های پیشینی، به دو شیوه: جدول چنداولویتی و حل سطح‌به‌سطح، همراه با بررسی هم‌خوانی آن‌ها |
| **راه‌حل MODM** | جدول‌های کامل سیمپلکس (بیگ‌ام یا دوفازی)، نمودار ناحیه‌ی شدنی و گوشه‌های مسئله‌های دومتغیره، و درخت شاخه و کران؛ فهرست مراحل در کنار صفحه برای پرش به هر کارت؛ هر جا مثال کتاب با داده‌های چاپ‌شده فرق دارد، یادداشتی برچسب‌دار کنار آن آمده است |
| **درس‌نامه** | ۲۱ درس برای آمادگی امتحان (۱۴ درس فصل اول، ۷ درس فصل دوم)، هر درس با ایده‌ی روش، فرمول‌ها همراه با معنای نمادها و طرز استفاده، یک مثال حل‌شده که اعدادش با موتور برنامه بررسی شده، دام‌های امتحانی و پیوند به واژه‌نامه، آزمون و زبانه‌ی مربوط؛ علامت «خواندم» و پیشرفت ذخیره می‌شود |
| **برگه‌ی فرمول** | همه‌ی ۵۱ فرمول درس‌ها در یک صفحه‌ی قابل چاپ، با جدول مقایسه‌ی روش‌ها (خروجی، ورودی لازم، نکته‌ی مهم) |
| **واژه‌نامه و آزمون** | واژه‌نامه‌ی دوزبانه‌ی ۴۵ مفهوم فصل اول و دوم، و آزمون خودسنجی ۴۳ پرسشی؛ همه با فیلتر فصل |
| **دقت محاسبه** | دقت کامل، یا گرد کردن در هر مرحله به ۲ تا ۶ رقم اعشار (۳ رقم، دقیقاً اعداد کتاب را می‌سازد) |
| **ظاهر** | حالت روشن و تاریک، راست‌به‌چپ کامل، سازگار با موبایل و صفحه‌خوان |
| **آفلاین** | پس از اولین بازدید، بدون اینترنت هم باز می‌شود؛ روی موبایل و رایانه قابل نصب است و نسخه‌های تازه را با یک کلیک دریافت می‌کند |

## مثال‌های کتاب

همه‌ی مثال‌ها با یک کلیک از منوی **«مثال‌های چندشاخصه»** (و در بخش چندهدفه، **«مثال‌های چندهدفه»**) باز می‌شوند و نتیجه‌ی مثال‌های کتاب با خود کتاب تطبیق داده شده است.

| مثال | موضوع | روش | صفحه |
|---|---|---|---|
| ۱-۱ تا ۱-۴ | انتخاب شغل | آنتروپی | ۶ |
| ۱-۵ | خرید رایانه | SAW | ۲۱ |
| ۱-۶ | خرید خودرو | TOPSIS | ۲۶ |
| ۱-۷ | خرید خودرو | ELECTRE | ۳۴ |
| ۱-۸ | خرید ماشین‌آلات | AHP | ۴۵ |
| ۱-۹ | انتخاب شهر | AHP با زیرشاخص | ۵۲ |
| ۱-۱۲ و ۱-۱۳ | مقایسه‌ی دو کالا | AHP و ANP | ۶۵ |
| مقایسه‌ی روش‌ها | خرید خودرو با سه روش | SAW · TOPSIS · ELECTRE | ۷۳ |
| مسئله‌ی ۲۶ (تمرین) | خرید خانه | SAW · TOPSIS · ELECTRE | ۸۲ |
| تمرین کلاسی (بیرون از کتاب) | سرمایه‌گذاری در شرکت | SAW · TOPSIS · ELECTRE | — |

## مثال‌های فصل دوم (MODM)

مثال‌ها از منوی **«مثال‌های فصل ۲»** در بخش MODM باز می‌شوند. اشکال‌های چاپی کتاب و تفاوت‌های داده، در برنامه به صورت یادداشت برچسب‌دار کنار مثال دیده می‌شوند.

| مثال | صفحه | موضوع | روش |
|---|---|---|---|
| ۲-۱ (الف) | ۹۳ | مفاهیم: جواب غیرمسلط | وزن‌دهی با وزن‌های برابر (برای نمایش مفهوم) |
| ۲-۱ (ب) | ۹۳ | مفاهیم: جواب بهینه‌ی همه‌ی هدف‌ها | وزن‌دهی با وزن‌های برابر (برای نمایش مفهوم) |
| ۲-۲ | ۹۶ | سود و اشتغال | محدودیت ε |
| ۲-۳ | ۹۸ | سود و تعداد محصول A | وزن‌دهی |
| ۲-۴ | ۱۰۱ | ریسک و سود | اولویت مطلق |
| ۲-۵ | ۱۰۴ | سود و تعداد محصول A | معیار جامع |
| ۲-۹ | ۱۱۸ | تبلیغات (متغیر صحیح) | برنامه‌ریزی آرمانی |
| ۲-۱۰ | ۱۲۰ | امکانات ورزشی (متغیر صحیح) | برنامه‌ریزی آرمانی |
| ۲-۱۱ | ۱۲۳ | سرمایه‌گذاری با ۱۰ متغیر | برنامه‌ریزی آرمانی |
| ۲-۱۲ | ۱۲۶ | حل ترسیمی آرمان‌ها | برنامه‌ریزی آرمانی |
| ۲-۱۳ | ۱۳۰ | افزودن آرمان پنجم به ۲-۱۲ | برنامه‌ریزی آرمانی |

## راهنمای سریع

۱. **داده‌ها:** گزینه‌ها، شاخص‌ها و ماتریس تصمیم را وارد کنید (یا یک مثال کتاب را باز کنید).
<br />
۲. **اوزان:** اهمیت شاخص‌ها را با آنتروپی، AHP یا ورود مستقیم تعیین کنید.
<br />
۳. **روش‌ها:** روش‌های رتبه‌بندی را انتخاب کنید؛ SAW، TOPSIS، ELECTRE، AHP یا ANP.
<br />
۴. **راه‌حل:** بهترین گزینه را همراه با تمام مراحل محاسبه ببینید و در صورت نیاز با دکمه‌ی «خروجی» گزارش را به‌صورت PDF، Word یا Excel بگیرید.

**بخش چندهدفه (MODM):** با کلید «چندهدفه» در سرصفحه وارد شوید.
<br />
۱. **مدل:** متغیرها (پیوسته یا صحیح)، توابع هدف و محدودیت‌های سیستمی را وارد کنید، یا یکی از «مثال‌های فصل ۲» را باز کنید.
<br />
۲. **آرمان‌ها:** برای برنامه‌ریزی آرمانی، مقدار هدف، انحراف نامطلوب، اولویت و وزن هر آرمان را تعیین کنید.
<br />
۳. **روش:** محدودیت ε، وزن‌دهی، اولویت مطلق، معیار جامع یا برنامه‌ریزی آرمانی را انتخاب کنید.
<br />
۴. **راه‌حل:** جدول‌های سیمپلکس، نمودار ناحیه (برای دو متغیر)، درخت شاخه و کران و جواب نهایی را ببینید؛ با فهرست مراحل کنار صفحه به هر کارت بروید.

**آمادگی امتحان:** دکمه‌ی «درس‌نامه، واژه‌نامه و آزمون» در سرصفحه، درس‌ها را باز می‌کند. درس‌ها را به ترتیب بخوانید و علامت «خواندم» بزنید، پیش از امتحان «برگه‌ی فرمول» را مرور یا چاپ کنید و با آزمون خودسنجی، خودتان را بسنجید.

## مجوز

این پروژه تحت مجوز [MIT](LICENSE) منتشر شده است؛ © ۲۰۲۶ دنیس عمادی. استفاده، کپی، تغییر و انتشار آن آزاد است، به شرط حفظ نام صاحب اثر.

<p align="center"><img src="docs/editor.png" alt="ویرایشگر مسئله و راهنمای چهارگامی" width="820" /></p>

</div>

---

<a id="english"></a>

## About

**MADM Stepwise** is a free, bilingual (Persian / English) web app that solves multi-attribute decision making problems and shows **every calculation step**: the formula, the formula with your numbers, the intermediate tables, the decision rule and a plain-language explanation. All of it is generated from the actual computation, so the text and the numbers can never disagree.

The app has a second side: **multi-objective decision making (MODM)**, with the same step-by-step style (simplex tableaux, region plots and branch-and-bound trees). The MADM / MODM switch in the header moves between the two sides.

Main source: Mansour Momeni, ***New Topics in Operations Research*** (مباحث نوین تحقیق در عملیات), Chapter 1: Multi-attribute decision making, and Chapter 2: Multi-objective decision making.

🔗 **Live app:** [idwnis.github.io/madm-stepwise](https://idwnis.github.io/madm-stepwise/) — free, works on desktop and mobile, even offline.

## Features

| Area | What it does |
|---|---|
| **Problem editor** | Alternatives and criteria (quantitative / qualitative, benefit / cost, units), a matrix grid with keyboard entry and paste from Excel, the textbook's 11-point bipolar scale or a score range of your choice (1–5, 1–100, …) for qualitative criteria, undo / redo, autosave in the browser |
| **Weights** | Direct input, Shannon entropy (with optional subjective λ), AHP (approximate or exact eigenvector, consistency check), group AHP (weighted geometric mean), weighted least squares and LINMAP |
| **Ranking** | SAW, TOPSIS, ELECTRE, AHP (with sub-criteria, plus revised AHP that avoids rank reversal) and ANP (supermatrix), with any normalization (vector, linear, min–max, none) |
| **When methods disagree** | Mean rank, Borda, Copeland and the partial order (Hasse diagram) |
| **Weight sensitivity** | Move one weight and watch the winners; the stable range of every weight |
| **Robustness** | Monte Carlo on all weights at once (±10 / 25 / 50 %, 1,000 runs) with rank acceptability, and a rank reversal test |
| **Method advisor** | Four questions suggest weighting and ranking methods, with the reason for each |
| **AHP help** | For an inconsistent matrix (IR > 0.1), the single judgment change that fixes it, applied with one click |
| **Worked solution** | Numbered step cards with KaTeX formulas, highlighted tables, "the idea" of each method and a score chart |
| **Decision report** | The recommendation, data, weights, rankings, robustness and caveats at a glance |
| **Excel input** | A template with a guide, a blank sheet and a filled example, for both MADM and MODM; mistakes are reported by cell address |
| **PDF, Word and Excel export** | A summary or the full worked solution: A4 PDF, Word with editable formulas, and Excel with real numbers that opens again in the app |
| **Save and share** | Save / open problem files, or copy a link that opens the same problem |
| **Multi-objective decisions (MODM)** | A model editor with several objectives, system constraints and goals; integer variables through branch and bound; exact rational arithmetic; model, goals, method and solution tabs; a four-step quick guide like the MADM side's |
| **MODM methods** | ε-constraint, weighting (with optional normalization), absolute priorities, global criterion (p = 1 or 2) and goal programming with pre-emptive priorities, solved two ways (multi-priority tableau and level-by-level LPs) with an agreement check |
| **MODM solution** | Full simplex tableaux (Big-M or two-phase), the feasible region and corner points of two-variable problems, and the branch-and-bound tree; a contents list beside the steps that jumps to any card; where an example differs from the printed book, a labelled note says so |
| **Lessons** | 21 exam-revision lessons (14 for Chapter 1, 7 for Chapter 2), each with the idea of the method, its formulas with what every symbol means and how to use them, a worked example whose numbers are checked against the engine, exam traps, and links to the glossary, the quiz and the matching editor tab; read marks and progress are saved |
| **Formula sheet** | All 51 lesson formulas on one printable page, with a table comparing the methods (output, required input, key point) |
| **Glossary and quiz** | A bilingual glossary of 45 key terms from Chapters 1 and 2 and a 43-question self-check quiz, all with a chapter filter |
| **Precision** | Full precision, or rounding at every step to 2–6 decimals (3 reproduces the textbook) |
| **Look and feel** | Light and dark themes, full right-to-left support, mobile-friendly, screen-reader tested (axe) |
| **Offline** | After the first visit it opens with no internet connection; installable on phones and desktops, with a one-click prompt when a new version is out |

## Textbook examples

Every example opens with one click from the **Multi-attribute examples** menu (on the MODM side, **Multi-objective examples**) and the book’s examples are checked against the book.

| Example | Topic | Method | Page |
|---|---|---|---|
| 1-1 to 1-4 | Choosing a job | Entropy | 6 |
| 1-5 | Buying a computer | SAW | 21 |
| 1-6 | Buying a car | TOPSIS | 26 |
| 1-7 | Buying a car | ELECTRE | 34 |
| 1-8 | Buying machinery | AHP | 45 |
| 1-9 | Choosing a city | AHP with sub-criteria | 52 |
| 1-12 and 1-13 | Two goods | AHP and ANP | 65 |
| Comparing methods | Buying a car, three methods | SAW · TOPSIS · ELECTRE | 73 |
| Problem 26 (exercise) | Buying a house | SAW · TOPSIS · ELECTRE | 82 |
| Class exercise (not from the book) | Investing in a company | SAW · TOPSIS · ELECTRE | — |

Textbook misprints found while checking the examples are noted next to the affected values in the test fixtures.

## Chapter 2 examples (MODM)

These open from the **Chapter 2 examples** menu on the MODM side. Printed errata and data differences appear as labelled notes next to the example.

| Example | Page | Topic | Method |
|---|---|---|---|
| 2-1 (a) | 93 | Concepts: a nondominated solution | weighting, equal weights (to show the concept) |
| 2-1 (b) | 93 | Concepts: a solution optimal for every objective | weighting, equal weights (to show the concept) |
| 2-2 | 96 | Profit and employment | ε-constraint |
| 2-3 | 98 | Profit and units of A | Weighting |
| 2-4 | 101 | Risk and profit | Absolute priority |
| 2-5 | 104 | Profit and units of A | Global criterion |
| 2-9 | 118 | Advertising (integer) | Goal programming |
| 2-10 | 120 | Sports facilities (integer) | Goal programming |
| 2-11 | 123 | Investment, 10 variables | Goal programming |
| 2-12 | 126 | Graphical goals | Goal programming |
| 2-13 | 130 | Example 2-12 plus a fifth goal | Goal programming |

## Quick guide

1. **Data:** enter the alternatives, the criteria and the decision matrix, or open a textbook example.
2. **Weights:** set how much each criterion matters, with entropy, AHP or direct input.
3. **Methods:** pick the ranking methods: SAW, TOPSIS, ELECTRE, AHP or ANP.
4. **Solution:** see the best alternative with every step of the calculation, and use **Export** to get the report as PDF, Word or Excel.

**The MODM side:** switch to it with **MODM** in the header.

1. **Model:** enter the variables (continuous or integer), the objectives and the system constraints, or open a Chapter 2 example.
2. **Goals:** for goal programming, set each goal's target, unwanted deviation, priority and weight.
3. **Method:** pick ε-constraint, weighting, lexicographic, global criterion or goal programming.
4. **Solution:** see the simplex tableaux, the region plot (for two variables), the branch-and-bound tree and the final answer; the contents list beside the steps takes you to any card.

**Exam revision:** the **Lessons, glossary & quiz** button in the header opens the lessons. Read them in order and mark each one read, review or print the **Formula sheet** before the exam, and test yourself with the quiz.

<p align="center"><img src="docs/solution-dark.png" alt="The AHP solution in dark mode, with weight sensitivity and robustness" width="820" /></p>

## Tech stack

- **React 19** + **TypeScript**, built with **Vite**
- **Tailwind CSS 4** with the flat "Ink & Parchment" design system (ink, parchment, antique gold and oxblood), light and dark; brand kit and guide in [`brand/kit`](brand/kit/brand-guide.md)
- **TailGrids** components on **React Aria** for accessible menus, popovers and controls
- **KaTeX** for formulas, **i18next** for Persian and English, **Vazirmatn** and **Inter** fonts
- **Vitest** + **Testing Library** + **axe-core** for engine, editor, app and accessibility tests

## Development

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # engine golden tests, editor tests, app tests (jsdom + axe)
npm run typecheck
npm run build
```

Every push to `main` runs the tests and deploys to GitHub Pages.

### Project structure

```
offline.ts       Vite plugin that writes the offline service worker (sw.js)
src/
├── engine/      pure TypeScript math; every method returns a step trace
│   └── modm/    exact rationals, Big-M / two-phase / priority simplex, QP, branch and bound
├── problem/     the editable problem model, sharing and the pipeline runner
├── samples/     the textbook examples
├── i18n/        all wording, Persian and English
├── study/       lessons, formula sheet data, glossary and quiz
├── components/  TailGrids UI components
└── ui/          React screens: editor, solution, report, study (MODM screens in ui/modm)
```

## Author

Made by **Denis Emadi** (دنیس عمادی), with sincere thanks to **Dr. Mousa Rahimi**.

## License

[MIT](LICENSE) © 2026 Denis Emadi. You may use, copy, modify and share this project, provided the copyright notice is kept.

<div align="center">
<br />
<sub>ساخته‌شده توسط <b>دنیس عمادی</b> · با سپاس از استاد محترم، جناب آقای <b>دکتر موسی رحیمی</b></sub>
<br />
<sub>Made by <b>Denis Emadi</b> · With sincere thanks to <b>Dr. Mousa Rahimi</b></sub>
</div>
