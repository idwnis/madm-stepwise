/**
 * Chapter 2 lessons (MODM). The running example of the worked steps:
 *   Max f1 = 3x1 + x2, Max f2 = x1 + 2x2
 *   s.t. x1 + x2 ≤ 4, x1 ≤ 3, x2 ≤ 3, x1, x2 ≥ 0
 * Corners (0,0) (3,0) (3,1) (1,3) (0,3); ideals f1* = 10 at (3,1), f2* = 7 at (1,3).
 * Every number below is recomputed with the engine in lessons.test.ts.
 */
import { F, type LessonBody } from './lessonKit';

const L = String.raw;

const MODEL = L`\begin{aligned} \max\; & f_1 = 3x_1 + x_2 \\ \max\; & f_2 = x_1 + 2x_2 \\ \text{s.t.}\; & x_1 + x_2 \le 4,\;\; x_1 \le 3,\;\; x_2 \le 3,\;\; x_1, x_2 \ge 0 \end{aligned}`;

export const CH2_LESSONS: LessonBody[] = [
  {
    id: 'modm-basics',
    titleFa: 'مفاهیم پایه‌ی تصمیم‌گیری چندهدفه', titleEn: 'Basics of multi-objective decision making',
    ideaFa: [
      'در MODM چند **تابع هدف** را هم‌زمان روی یک **ناحیه‌ی شدنی** (محدودیت‌های سیستمی) بهینه می‌کنیم. معمولاً هیچ نقطه‌ای همه‌ی اهداف را با هم بهینه نمی‌کند، پس «جواب بهینه» به معنای فصل‌های قبل وجود ندارد.',
      '**جواب ایده‌آل**: مقدار بهینه‌ی هر هدف وقتی تنها حل شود (f_i*). معمولاً دست‌نیافتنی است. **جواب کارا (غیرمسلط، پارتو)**: نقطه‌ای که نمی‌توان یک هدف را بهتر کرد مگر اینکه هدف دیگری بدتر شود. **جواب ترجیحی**: جواب کارایی که تصمیم‌گیرنده انتخاب می‌کند. **جواب رضایت‌بخش**: جوابی که به سطح قابل قبول همه‌ی اهداف می‌رسد، حتی اگر کارا نباشد.',
      '**جدول بازده (pay-off)**: هر هدف را تنها بهینه کنید و مقدار بقیه‌ی اهداف را در همان نقطه بنویسید. قطر این جدول همان ایده‌آل‌هاست.',
    ],
    ideaEn: [
      'In MODM several **objective functions** are optimized at once over one **feasible region** (the system constraints). Usually no point optimizes all objectives together, so there is no “optimal solution” in the earlier sense.',
      '**Ideal solution**: each objective’s best value when optimized alone (f_i*); usually unreachable. **Efficient (non-dominated, Pareto) solution**: a point where no objective can improve without another getting worse. **Preferred solution**: the efficient solution the decision-maker picks. **Satisfying solution**: one that reaches an acceptable level of every objective, even if not efficient.',
      'The **pay-off table**: optimize each objective alone and write the other objectives’ values at that point. Its diagonal is the ideal.',
    ],
    formulas: [
      F(L`\begin{gathered} \max\; F(x) = \big(f_1(x), \dots, f_k(x)\big) \\ \text{s.t.} \; x \in X = \{x \mid g_r(x) \le b_r,\; x \ge 0\} \end{gathered}`,
        ['مدل کلی MODM', 'General MODM model'],
        ['k تعداد اهداف، X ناحیه‌ی شدنی.', 'k objectives, X is the feasible region.'],
        ['مسئله را اول به همین شکل بنویسید: اهداف جدا، محدودیت‌ها جدا.', 'Write the problem this way first: objectives apart from constraints.']),
      F(L`f_i^{*} = \max_{x \in X} f_i(x), \quad i = 1..k`,
        ['جواب ایده‌آل', 'Ideal solution'],
        ['f_i* بهترین مقدار هدف i به تنهایی.', 'f_i* is the best value of objective i alone.'],
        ['برای هر هدف یک برنامه‌ریزی خطی جدا حل کنید.', 'Solve one LP per objective.']),
      F(L`\begin{gathered} x^{0} \text{ efficient} \iff \nexists\, x \in X: \\ f_i(x) \ge f_i(x^{0}) \;\forall i \;\text{ and }\; f_l(x) > f_l(x^{0}) \text{ for some } l \end{gathered}`,
        ['جواب کارا (پارتو)', 'Efficient (Pareto) solution'],
        ['هیچ نقطه‌ی شدنی دیگری در همه‌ی اهداف دست‌کم به همان خوبی و در یکی بهتر نیست.', 'No other feasible point is at least as good on every objective and better on one.'],
        ['در حل ترسیمی، رأس‌ها را با هم مقایسه کنید و رأس‌های مغلوب را خط بزنید.', 'Graphically, compare the corners and cross out the dominated ones.']),
    ],
    example: {
      fa: [
        'مثال جاری فصل دوم (پایین). رأس‌ها و (f1, f2): (0,0) ← (0, 0)، (3,0) ← (9, 3)، (3,1) ← (10, 5)، (1,3) ← (6, 7)، (0,3) ← (3, 6).',
        'ایده‌آل: f1* = 10 در (3,1) و f2* = 7 در (1,3)؛ نقطه‌ای با (10, 7) وجود ندارد.',
        'جدول بازده: سطر f1 ← (10, 5)، سطر f2 ← (6, 7). رأس‌های (3,1) و (1,3) و پاره‌خط بین آن‌ها کارا هستند؛ (0,3) با (1,3) مغلوب می‌شود.',
      ],
      en: [
        'The running example of Chapter 2 (below). Corners and (f1, f2): (0,0) → (0, 0), (3,0) → (9, 3), (3,1) → (10, 5), (1,3) → (6, 7), (0,3) → (3, 6).',
        'Ideal: f1* = 10 at (3,1) and f2* = 7 at (1,3); no point gives (10, 7).',
        'Pay-off table: row f1 → (10, 5), row f2 → (6, 7). The corners (3,1) and (1,3) and the segment between them are efficient; (0,3) is dominated by (1,3).',
      ],
      latex: [MODEL],
    },
    trapsFa: [
      'جواب کارا همه‌ی اهداف را هم‌زمان بهینه نمی‌کند؛ فقط هیچ جواب دیگری بر آن مسلط نیست.',
      'جواب ایده‌آل معمولاً شدنی نیست.',
      'جواب رضایت‌بخش ممکن است کارا نباشد.',
    ],
    trapsEn: [
      'An efficient solution does not optimize every objective at once; it is just not dominated.',
      'The ideal is usually infeasible.',
      'A satisfying solution need not be efficient.',
    ],
    terms: ['modm', 'nondominated'],
    quiz: [34],
    tab: 'modm/model',
  },
  {
    id: 'lp-toolkit',
    titleFa: 'ابزار حل: سیمپلکس، M بزرگ و شاخه و کران', titleEn: 'Toolkit: simplex, Big-M, branch and bound',
    ideaFa: [
      'همه‌ی روش‌های فصل دوم مسئله را به یک یا چند **برنامه‌ریزی خطی** تبدیل می‌کنند که با **سیمپلکس** حل می‌شود. محدودیت ≤ یک متغیر کمکی (slack) می‌گیرد؛ محدودیت ≥ یک متغیر مازاد و یک متغیر **مصنوعی**؛ محدودیت = فقط متغیر مصنوعی.',
      'در روش **M بزرگ** متغیر مصنوعی با جریمه‌ی خیلی بزرگ M در تابع هدف می‌آید تا در جواب نهایی صفر شود (اگر صفر نشد، مسئله نشدنی است). اگر متغیرها باید **عدد صحیح** باشند، از **شاخه و کران** استفاده می‌شود.',
    ],
    ideaEn: [
      'Every Chapter 2 method turns the problem into one or more **linear programs** solved with the **simplex** method. A ≤ constraint gets a slack variable; a ≥ constraint a surplus and an **artificial** variable; an = constraint only an artificial variable.',
      'In the **Big-M** method an artificial variable enters the objective with a huge penalty M so it is driven to zero (if it is not, the problem is infeasible). If variables must be **integer**, **branch and bound** is used.',
    ],
    formulas: [
      F(L`\begin{gathered} z_j = \sum_{i \in B} c_{B_i}\, a_{ij} \\ c_j - z_j \end{gathered}`,
        ['سطر ارزیابی سیمپلکس', 'Simplex evaluation row'],
        ['c_B ضرایب متغیرهای پایه، a_ij درایه‌های جدول.', 'c_B are the basic variables’ costs, a_ij the tableau entries.'],
        ['در Max، ستونی با بزرگ‌ترین c_j − z_j مثبت وارد پایه می‌شود؛ وقتی همه ≤ 0 شدند جدول بهینه است.', 'For Max, the column with the largest positive c_j − z_j enters; when all are ≤ 0 the tableau is optimal.']),
      F(L`\theta = \min_{i:\, a_{ik} > 0} \frac{b_i}{a_{ik}}`,
        ['آزمون نسبت', 'Ratio test'],
        ['k ستون ورودی، b سمت راست.', 'k is the entering column, b the right-hand side.'],
        ['سطری که کمترین نسبت را دارد متغیر خروجی را تعیین می‌کند؛ فقط درایه‌های مثبت.', 'The row with the smallest ratio gives the leaving variable; positive entries only.']),
      F(L`\max\; z = \sum_j c_j x_j - M \sum_r A_r`,
        ['روش M بزرگ', 'Big-M method'],
        ['A_r متغیرهای مصنوعی، M عدد بسیار بزرگ.', 'A_r are the artificial variables, M a very large number.'],
        ['در Min علامت جریمه + است. اگر در جدول نهایی A_r > 0 ماند، مسئله جواب شدنی ندارد.', 'For Min the penalty is +M. If some A_r > 0 remains at the end, the problem is infeasible.']),
      F(L`x_j \le \lfloor x_j^{*} \rfloor \quad \text{or} \quad x_j \ge \lceil x_j^{*} \rceil`,
        ['شاخه‌زدن در شاخه و کران', 'Branching in branch and bound'],
        ['x_j* مقدار کسری در جواب آزاد (LP).', 'x_j* is the fractional value in the relaxed LP.'],
        ['هر گره را بدون شرط صحیح حل کنید؛ اگر کسری بود دو شاخه بسازید. گره‌ای که بدتر از بهترین جواب صحیح فعلی است هرس می‌شود.', 'Solve each node without integrality; if fractional, make two branches. Prune a node worse than the best integer solution so far.']),
    ],
    example: {
      fa: ['حل جداگانه‌ی f1 در مثال جاری با سیمپلکس: ابتدا x1 (بیشترین c − z = 3) وارد می‌شود و با آزمون نسبت min(4/1, 3/1) = 3 به x1 = 3 می‌رسیم؛ سپس x2 وارد می‌شود و جواب (3, 1) با f1* = 10 به دست می‌آید.'],
      en: ['Solving f1 alone in the running example: x1 enters first (largest c − z = 3), the ratio test min(4/1, 3/1) = 3 gives x1 = 3; then x2 enters and the optimum (3, 1) with f1* = 10 follows.'],
    },
    trapsFa: [
      'در آزمون نسبت فقط درایه‌های **مثبت** ستون ورودی شرکت می‌کنند.',
      'متغیر مصنوعی مثبت در جدول نهایی = مسئله‌ی نشدنی.',
    ],
    trapsEn: [
      'Only **positive** entries of the entering column take part in the ratio test.',
      'A positive artificial variable at the end = an infeasible problem.',
    ],
    terms: [],
    quiz: [],
    tab: 'modm/method',
  },
  {
    id: 'eps-constraint',
    titleFa: 'روش تبدیل تابع هدف به محدودیت (ε)', titleEn: 'Objective-to-constraint (ε-constraint) method',
    ideaFa: [
      'یک هدف (معمولاً مهم‌ترین) به عنوان تابع هدف **نگه داشته می‌شود** و بقیه‌ی اهداف به **محدودیت** تبدیل می‌شوند: «دست‌کم به اندازه‌ی ε_i باشند». سپس یک برنامه‌ریزی خطی عادی حل می‌شود.',
      'با تغییر ε ها می‌توان جواب‌های کارای مختلف را پیدا کرد. ε باید بین بدترین و بهترین مقدار آن هدف (از جدول بازده) باشد؛ وگرنه ممکن است مسئله نشدنی شود.',
    ],
    ideaEn: [
      'One objective (usually the most important) is **kept** as the objective and the others become **constraints**: “at least ε_i”. Then an ordinary LP is solved.',
      'Changing the ε’s traces different efficient solutions. ε should lie between the worst and best value of that objective (from the pay-off table), or the problem may become infeasible.',
    ],
    formulas: [
      F(L`\begin{gathered} \max\; f_l(x) \\ \text{s.t.} \;\; f_i(x) \ge \varepsilon_i \;\; (i \ne l), \;\; x \in X \end{gathered}`,
        ['مدل محدودیت ε', 'ε-constraint model'],
        ['f_l هدف نگه‌داشته‌شده، ε_i حداقل سطح قابل قبول هدف i.', 'f_l is the kept objective, ε_i the least acceptable level of objective i.'],
        ['برای هدف Min، محدودیت به شکل f_i(x) ≤ ε_i نوشته می‌شود.', 'For a Min objective the constraint is f_i(x) ≤ ε_i.']),
    ],
    example: {
      fa: [
        'f1 را نگه می‌داریم و f2 ≥ 6 را اضافه می‌کنیم: Max 3x1 + x2 با x1 + 2x2 ≥ 6 و محدودیت‌های قبلی.',
        'جواب: (2, 2) با f1 = 8 و f2 = 6. با ε = 5 به (3, 1) و با ε = 7 به (1, 3) می‌رسیم.',
      ],
      en: [
        'Keep f1 and add f2 ≥ 6: Max 3x1 + x2 with x1 + 2x2 ≥ 6 and the original constraints.',
        'Solution: (2, 2) with f1 = 8 and f2 = 6. ε = 5 gives (3, 1) and ε = 7 gives (1, 3).',
      ],
      latex: [L`\max\; 3x_1 + x_2 \;\; \text{s.t.} \;\; x_1 + 2x_2 \ge 6,\;\; x_1 + x_2 \le 4,\;\; x_1 \le 3,\;\; x_2 \le 3`],
    },
    trapsFa: [
      'محدودیت جدید ≥ است و در سیمپلکس متغیر مصنوعی (M بزرگ) لازم دارد.',
      'ε خارج از بازه‌ی جدول بازده ممکن است مسئله را نشدنی کند.',
    ],
    trapsEn: [
      'The new constraint is ≥, so the simplex needs an artificial variable (Big-M).',
      'An ε outside the pay-off range may make the problem infeasible.',
    ],
    terms: ['nondominated'],
    quiz: [],
    tab: 'modm/method',
  },
  {
    id: 'weighting',
    titleFa: 'روش وزن‌دهی به اهداف', titleEn: 'Weighting method',
    ideaFa: [
      'اهداف با وزن‌های w_i در **یک تابع هدف** ترکیب می‌شوند. هدف Min با علامت منفی وارد می‌شود (Max(−f)). جمع وزن‌ها ۱ است.',
      'کتاب سه نکته می‌گوید: (۱) 0 ≤ w_i ≤ 1 و Σw_i = 1؛ (۲) همه‌ی اهداف باید Max (یا همه Min) باشند، پس Min f به Max (−f) تبدیل می‌شود؛ (۳) ضرایب اهداف باید **هم‌مقیاس** باشند؛ وگرنه (مثلاً سود به ریال و اشتغال به نفر) هر ضریب یک هدف بر **مجموع ضرایب همان هدف** تقسیم می‌شود (برنامه برای ضریب منفی قدرمطلق می‌گیرد).',
      'اگر هدف اول **۳ برابر** دومی مهم باشد: w₁ = 3/(3+1) = 0.75 و w₂ = 1/(3+1) = 0.25. با وزن‌های مثبت، جواب همیشه کاراست.',
    ],
    ideaEn: [
      'The objectives are combined with weights w_i into **one objective**. A Min objective enters with a minus sign (Max(−f)). The weights add up to 1.',
      'The book lists three points: (1) 0 ≤ w_i ≤ 1 and Σw_i = 1; (2) all objectives must be Max (or all Min), so Min f becomes Max (−f); (3) the objectives’ coefficients must be **commensurate**; if not (profit in rials, employment in people) each coefficient of an objective is divided by **the sum of that objective’s coefficients** (the app takes absolute values for negative ones).',
      'If the first objective is **3 times** as important as the second: w₁ = 3/(3+1) = 0.75 and w₂ = 1/(3+1) = 0.25. With positive weights the solution is always efficient.',
    ],
    formulas: [
      F(L`\begin{gathered} \max\; Z = \sum_{i=1}^{k} w_i\, \frac{f_i(x)}{s_i} \quad \text{s.t.} \;\; x \in X \\ \sum_i w_i = 1 \end{gathered}`,
        ['مدل وزن‌دهی', 'Weighting model'],
        ['s_i مقیاس هدف i (مثلاً جمع قدرمطلق ضرایب؛ بدون بی‌مقیاس‌سازی s_i = 1).', 's_i is the scale of objective i (e.g. the sum of absolute coefficients; s_i = 1 without scaling).'],
        ['ضرایب هر متغیر را در همه‌ی اهداف با وزن جمع کنید تا یک تابع خطی به دست آید؛ سپس سیمپلکس.', 'Add each variable’s weighted coefficients over all objectives to get one linear function, then run the simplex.']),
    ],
    example: {
      fa: [
        'w = (0.5, 0.5) بدون بی‌مقیاس‌سازی: Z = 0.5(3x1 + x2) + 0.5(x1 + 2x2) = 2x1 + 1.5x2.',
        'در رأس‌ها: (3,1) ← 7.5 و (1,3) ← 6.5؛ جواب (3, 1) با Z = 7.5.',
        'با بی‌مقیاس‌سازی (s1 = 4، s2 = 3) هم همان (3, 1) به دست می‌آید با Z = 2.083.',
      ],
      en: [
        'w = (0.5, 0.5) without scaling: Z = 0.5(3x1 + x2) + 0.5(x1 + 2x2) = 2x1 + 1.5x2.',
        'At the corners: (3,1) → 7.5 and (1,3) → 6.5; the solution is (3, 1) with Z = 7.5.',
        'With scaling (s1 = 4, s2 = 3) the same (3, 1) results, with Z = 2.083.',
      ],
    },
    trapsFa: [
      'هدف Min را با علامت منفی وارد کنید.',
      'اگر جمع وزن‌ها ۱ نبود، بر جمعشان تقسیم کنید.',
      'بدون بی‌مقیاس‌سازی، هدفی با ضرایب بزرگ‌تر بر بقیه غلبه می‌کند.',
    ],
    trapsEn: [
      'Enter a Min objective with a minus sign.',
      'If the weights do not add up to 1, divide by their sum.',
      'Without scaling, the objective with larger coefficients dominates.',
    ],
    terms: ['weightingMethod', 'weight', 'nondominated'],
    quiz: [],
    tab: 'modm/method',
  },
  {
    id: 'lexicographic',
    titleFa: 'روش اولویت مطلق (لکسیکوگرافیک)', titleEn: 'Lexicographic (absolute priority) method',
    ideaFa: [
      'اهداف **پیش از حل** بر اساس اهمیت مرتب می‌شوند. ابتدا مهم‌ترین هدف تنها بهینه می‌شود. سپس هدف بعدی بهینه می‌شود با این شرط که هدف قبلی **در مقدار بهینه‌اش ثابت بماند**؛ و همین‌طور تا آخر.',
      'هدف پایین‌تر هرگز به قیمت از دست رفتن حتی ذره‌ای از هدف بالاتر بهتر نمی‌شود. اگر در مرحله‌ای جواب یکتا باشد، اهداف بعدی دیگر اثری ندارند.',
    ],
    ideaEn: [
      'The objectives are **ordered by importance before solving**. First the most important one is optimized alone. Then the next is optimized with the previous one **fixed at its optimum**, and so on.',
      'A lower objective is never improved at the cost of even a little of a higher one. If a stage has a unique solution, the later objectives no longer matter.',
    ],
    formulas: [
      F(L`\begin{gathered} \text{stage } r: \;\; \max\; f_r(x) \\ \text{s.t.} \;\; x \in X, \;\; f_i(x) = f_i^{*} \;\; (i < r) \end{gathered}`,
        ['مرحله‌ی r', 'Stage r'],
        ['f_i* مقدار بهینه‌ی هدف i در مرحله‌ی خودش.', 'f_i* is objective i’s optimum from its own stage.'],
        ['به ترتیب اولویت حل کنید و هر بار یک محدودیت (= یا ≥ برای Max) اضافه کنید.', 'Solve in priority order, adding one constraint (= or ≥ for Max) each time.']),
    ],
    example: {
      fa: [
        'ترتیب: اول f2، بعد f1. مرحله‌ی ۱: Max x1 + 2x2 ← (1, 3) با f2 = 7 (یکتا).',
        'مرحله‌ی ۲: Max 3x1 + x2 با x1 + 2x2 = 7 ← همان (1, 3) با f1 = 6. در مقایسه با روش وزن‌دهی، f1 کمتری گرفتیم چون f2 اولویت مطلق داشت.',
      ],
      en: [
        'Order: f2 first, then f1. Stage 1: Max x1 + 2x2 → (1, 3) with f2 = 7 (unique).',
        'Stage 2: Max 3x1 + x2 with x1 + 2x2 = 7 → the same (1, 3) with f1 = 6. Compared with weighting, f1 is lower because f2 had absolute priority.',
      ],
    },
    trapsFa: [
      'این تنها روش فصل که ترتیب اهمیت را **پیش از حل** لازم دارد (معیار جامع نه وزن می‌خواهد و نه ترتیب).',
      'در مرحله‌ی بعد، هدف قبلی را در مقدار بهینه‌اش ثابت کنید، نه در «دست‌کم صفر».',
    ],
    trapsEn: [
      'This is the method that needs the order of importance **before solving** (the global criterion needs neither weights nor order).',
      'At the next stage fix the previous objective at its optimum, not at “at least zero”.',
    ],
    terms: ['absolutePriority', 'priority'],
    quiz: [36, 42],
    tab: 'modm/method',
  },
  {
    id: 'global-criterion',
    titleFa: 'روش معیار جامع', titleEn: 'Global criterion method',
    ideaFa: [
      'ابتدا ایده‌آل هر هدف (f_i*) جداگانه پیدا می‌شود. سپس نقطه‌ای انتخاب می‌شود که مجموع **انحراف‌های نسبی** از ایده‌آل‌ها کمینه شود. این روش **نه وزن می‌خواهد و نه اولویت**؛ فقط پارامتر p.',
      'با p = 1 مسئله خطی است (سیمپلکس) و جواب در یک رأس است؛ با p = 2 درجه‌دوم است و جواب ممکن است روی یک ضلع، بین دو رأس، قرار گیرد و متعادل‌تر باشد.',
    ],
    ideaEn: [
      'First each objective’s ideal (f_i*) is found separately. Then the point minimizing the sum of **relative deviations** from the ideals is chosen. The method needs **neither weights nor priorities**, only the parameter p.',
      'With p = 1 the problem is linear (simplex) and the solution is a corner; with p = 2 it is quadratic and the solution may sit on an edge between corners, more balanced.',
    ],
    formulas: [
      F(L`\min\; Z = \sum_{i=1}^{k} \left( \frac{f_i^{*} - f_i(x)}{f_i^{*}} \right)^{p} \quad \text{s.t.} \;\; x \in X`,
        ['مدل معیار جامع', 'Global criterion model'],
        ['f_i* ایده‌آل هدف i؛ p معمولاً ۱ یا ۲.', 'f_i* is objective i’s ideal; p is usually 1 or 2.'],
        ['برای هدف Min صورت کسر f_i(x) − f_i* است. با p = 1 جمله‌ها را باز کنید تا یک تابع خطی به‌علاوه‌ی یک عدد ثابت بماند.', 'For a Min objective the numerator is f_i(x) − f_i*. With p = 1 expand the terms into a linear function plus a constant.']),
    ],
    example: {
      fa: [
        'ایده‌آل‌ها: f1* = 10، f2* = 7.',
        'p = 1: Z = (10 − f1)/10 + (7 − f2)/7. در (3,1): 0 + 2/7 = 0.286؛ در (1,3): 0.4 + 0 = 0.4 ← جواب (3, 1).',
        'p = 2: جواب روی ضلع x1 + x2 = 4 است: x = (2.324, 1.676)، f = (8.65, 5.68) و Z = 2/37 = 0.054.',
      ],
      en: [
        'Ideals: f1* = 10, f2* = 7.',
        'p = 1: Z = (10 − f1)/10 + (7 − f2)/7. At (3,1): 0 + 2/7 = 0.286; at (1,3): 0.4 + 0 = 0.4 → solution (3, 1).',
        'p = 2: the solution lies on the edge x1 + x2 = 4: x = (2.324, 1.676), f = (8.65, 5.68) and Z = 2/37 = 0.054.',
      ],
    },
    trapsFa: [
      'معیار جامع نیازی به وزن یا اولویت ندارد؛ این سؤال رایج است.',
      'مخرج کسر خودِ ایده‌آل است (انحراف **نسبی**)، نه ۱.',
      'رفتن از p = 1 به p = 2 جواب را از رأس به سمت جوابی متعادل‌تر می‌برد.',
    ],
    trapsEn: [
      'The global criterion needs no weights or priorities — a common question.',
      'The denominator is the ideal itself (a **relative** deviation), not 1.',
      'Going from p = 1 to p = 2 moves the solution from a corner towards a more balanced one.',
    ],
    terms: ['globalCriterion', 'ideal'],
    quiz: [35, 43],
    tab: 'modm/method',
  },
  {
    id: 'goal-programming',
    titleFa: 'برنامه‌ریزی آرمانی', titleEn: 'Goal programming',
    ideaFa: [
      'برای هر هدف یک **آرمان** (مقدار مطلوب) تعیین می‌شود و دو متغیر انحرافی می‌گیرد: d⁻ (**کمتر محقق**: کمبود از آرمان) و d⁺ (**بیشتر محقق**: بیشی از آرمان). تابع هدف فقط **انحراف‌های نامطلوب** را کمینه می‌کند.',
      'آرمان ≥ (مثل «سود دست‌کم ۴۲۰»): d⁻ نامطلوب. آرمان ≤ (مثل «بودجه حداکثر ...»): d⁺ نامطلوب. آرمان =: هر دو نامطلوب. محدودیت‌های **سیستمی** (منابع واقعی) هرگز نقض نمی‌شوند؛ آرمان‌ها می‌توانند نقض شوند.',
      'با **اولویت‌های مطلق** P1 ≫ P2 ≫ …، ابتدا سطح P1 کمینه می‌شود؛ سطح پایین‌تر فقط بدون آسیب به سطح بالاتر بهتر می‌شود. در یک سطح می‌توان به انحراف‌ها **وزن** داد.',
      'کتاب سه راه اولویت‌بندی آرمان‌ها را نام می‌برد: **رتبه‌بندی ترتیبی** (سطح‌های P1، P2، …)، **رتبه‌بندی اصلی** (وزن مشخص برای هر انحراف) و **ترکیبی از این دو**. اگر آرمان‌ها ابعاد (واحد) متفاوتی دارند، مثلاً ریال، ساعت و تعداد کالا، مناسب‌ترین راه **رتبه‌بندی ترتیبی** است، چون جمع انحراف‌های ناهم‌واحد بی‌معناست.',
      'مدل GP **چهار جزء** دارد: متغیرهای تصمیم، محدودیت‌های سیستمی، محدودیت‌های آرمانی و تابع هدف.',
    ],
    ideaEn: [
      'Each objective gets a **goal** (a target value) and two deviation variables: d⁻ (under-achievement) and d⁺ (over-achievement). The objective minimizes only the **unwanted deviations**.',
      'A ≥ goal (such as “profit at least 420”): d⁻ is unwanted. A ≤ goal (such as “budget at most …”): d⁺ is unwanted. An = goal: both. **System** constraints (real resources) are never violated; goals may be.',
      'With **pre-emptive priorities** P1 ≫ P2 ≫ …, level P1 is minimized first; a lower level improves only without hurting a higher one. Inside a level the deviations can be **weighted**.',
      'The book names three ways to prioritize goals: **ordinal ranking** (levels P1, P2, …), **cardinal ranking** (a stated weight for each deviation) and **a combination of the two**. When the goals have different dimensions (units), such as rials, hours and units of stock, **ordinal ranking** is the most suitable, because adding deviations in different units is meaningless.',
      'A GP model has **four parts**: decision variables, system constraints, goal constraints and the objective function.',
    ],
    formulas: [
      F(L`\begin{gathered} f_i(x) + d_i^{-} - d_i^{+} = b_i \\ d_i^{-}, d_i^{+} \ge 0, \;\; d_i^{-} \cdot d_i^{+} = 0 \end{gathered}`,
        ['محدودیت آرمانی', 'Goal constraint'],
        ['b_i مقدار آرمان؛ d⁻ کمبود و d⁺ بیشی.', 'b_i is the target; d⁻ is the shortfall and d⁺ the excess.'],
        ['هر آرمان را با این شکل بنویسید. هر دو انحراف با هم مثبت نمی‌شوند (ولی هر دو می‌توانند صفر باشند).', 'Write every goal this way. Both deviations are never positive together (but both can be zero).']),
      F(L`\begin{gathered} \min\; Z = P_1 \Big(\sum w^{-} d^{-} + w^{+} d^{+}\Big)_{1} + P_2 \Big(\dots\Big)_{2} + \dots \\ P_1 \gg P_2 \gg \dots \end{gathered}`,
        ['تابع هدف آرمانی', 'Goal objective'],
        ['P_r سطح اولویت؛ w وزن انحراف در همان سطح.', 'P_r is a priority level; w is a deviation’s weight inside the level.'],
        ['فقط انحراف‌های نامطلوب را بنویسید. مثلاً اگر کمبود سه برابر بیشی زیان دارد: P1(3d⁻ + d⁺).', 'Write only the unwanted deviations. E.g. if a shortfall costs three times an excess: P1(3d⁻ + d⁺).']),
    ],
    example: {
      fa: [
        'آرمان‌ها: P1: 3x1 + x2 ≥ 9 و P2: x1 + 2x2 ≥ 7، با همان محدودیت‌های سیستمی.',
        'Min Z = P1·d₁⁻ + P2·d₂⁻. سطح P1 کاملاً برآورده می‌شود (d₁⁻ = 0)، اما هر دو آرمان با هم ممکن نیستند.',
        'جواب: (2.5, 1.5)؛ f2 = 5.5 پس d₂⁻ = 1.5. میزان دستیابی: P1 = 0، P2 = 1.5.',
      ],
      en: [
        'Goals: P1: 3x1 + x2 ≥ 9 and P2: x1 + 2x2 ≥ 7, with the same system constraints.',
        'Min Z = P1·d₁⁻ + P2·d₂⁻. Level P1 is fully met (d₁⁻ = 0), but both goals cannot be met together.',
        'Solution: (2.5, 1.5); f2 = 5.5 so d₂⁻ = 1.5. Achievement: P1 = 0, P2 = 1.5.',
      ],
      latex: [L`\begin{aligned} \min\; & Z = P_1 d_1^{-} + P_2 d_2^{-} \\ \text{s.t.}\; & 3x_1 + x_2 + d_1^{-} - d_1^{+} = 9 \\ & x_1 + 2x_2 + d_2^{-} - d_2^{+} = 7 \\ & x_1 + x_2 \le 4,\; x_1 \le 3,\; x_2 \le 3 \end{aligned}`],
    },
    trapsFa: [
      'در آرمان ≥ انحراف منفی (d⁻) نامطلوب است؛ در آرمان ≤ انحراف مثبت (d⁺).',
      'محدودیت سیستمی را حتی برای آرمان خیلی مهم نمی‌توان نقض کرد.',
      'گزاره‌ی «همیشه یکی از d⁻ و d⁺ صفر و دیگری مثبت است» نادرست است: هر دو می‌توانند صفر باشند.',
      'مدل آرمانی بدون محدودیت سیستمی همیشه شدنی است (انحراف‌ها هر کمبودی را جبران می‌کنند).',
      'نسبت مثل «x1 به x2 برابر ۳ به ۴»: 4x1 − 3x2 + d⁻ − d⁺ = 0.',
    ],
    trapsEn: [
      'In a ≥ goal the negative deviation (d⁻) is unwanted; in a ≤ goal the positive one (d⁺).',
      'A system constraint cannot be violated, even for a very important goal.',
      '“One of d⁻, d⁺ is always zero and the other positive” is false: both can be zero.',
      'A goal model without system constraints is always feasible (the deviations absorb any gap).',
      'A ratio such as “x1 to x2 is 3 to 4”: 4x1 − 3x2 + d⁻ − d⁺ = 0.',
    ],
    terms: ['gp', 'goal', 'deviation', 'unwantedDeviation', 'goalConstraints', 'systemConstraints', 'priority', 'cardinalRanking', 'ordinalRanking', 'overachievement', 'underachievement'],
    quiz: [26, 27, 28, 29, 30, 31, 32, 33, 37, 38, 39, 40, 41],
    tab: 'modm/goals',
  },
];
